// Linux host for a read-only, newline-delimited temperature stream.
#define _DEFAULT_SOURCE
#include "blasto.h"
#include <errno.h>
#include <fcntl.h>
#include <poll.h>
#include <signal.h>
#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>
#include <string.h>
#include <termios.h>
#include <time.h>
#include <unistd.h>

static volatile sig_atomic_t stopping;

static void stop(int signal_number) {
    (void)signal_number;
    stopping = 1;
}

// T= followed by a canonical signed integer with at most three digits.
// Use explicit lengths so a NUL cannot hide trailing bytes.
static bool parse(const char *line, size_t n, int *degrees) {
    if (n && line[n - 1] == '\r') n--;
    if (n < 3 || line[0] != 'T' || line[1] != '=') return false;
    bool negative = line[2] == '-';
    size_t i = negative ? 3 : 2;
    if (i == n || n - i > 3) return false;
    if (line[i] == '0' && (negative || i + 1 != n)) return false;
    int value = 0;
    for (; i < n; ++i) {
        if (line[i] < '0' || line[i] > '9') return false;
        value = value * 10 + (line[i] - '0');
    }
    *degrees = negative ? -value : value;
    return true;
}

static int report(const char *line, size_t n, bool overflow, bool *sampled) {
    int degrees;
    if (overflow) return puts("{\"error\":\"too_long\"}");
    if (!parse(line, n, &degrees)) return puts("{\"error\":\"syntax\"}");
    BlastoResult result = blasto_v1_i16_to_u8_warning(BLASTO_ABI_VERSION, degrees);
    if (result.status != BLASTO_OK || result.value < 0 || result.value > 2) {
        fputs("Temperature rule failed.\n", stderr);
        return -1;
    }
    if (result.value == 2) return puts("{\"error\":\"range\"}");
    *sampled = true;
    return printf("{\"celsius\":%d,\"warning\":%s}\n", degrees, result.value ? "true" : "false");
}

static int monitor(int fd, bool serial, int timeout_ms, bool stale) {
    struct pollfd input = { .fd = fd, .events = POLLIN };
    char block[256], line[7]; // Longest valid payload is T=-999 followed by CR.
    size_t n = 0;
    bool overflow = false;
    int64_t deadline = 0;
    bool reported = false;
    while (!stopping) {
        // Keep the short shutdown poll even for a long interval.
        int wait_ms = 500;
        bool last_wait = false;
        if (timeout_ms && !reported) {
            struct timespec ts;
            if (clock_gettime(CLOCK_MONOTONIC, &ts)) { perror("clock"); return 1; }
            const int64_t ns_per_ms = 1000000;
            int64_t now = (int64_t)ts.tv_sec * 1000000000 + ts.tv_nsec;
            if (!deadline) deadline = now + timeout_ms * ns_per_ms;
            int64_t left = deadline - now;
            if (left <= wait_ms * ns_per_ms) {
                // Round up so a partial millisecond never expires early.
                wait_ms = left <= 0 ? 0 : (int)((left + ns_per_ms - 1) / ns_per_ms);
                last_wait = true;
            }
        }
        // Queued bytes take priority for idle. A noisy source may always
        // be readable, so check for stale readings between input blocks.
        int ready = stale && wait_ms == 0 ? 0 : poll(&input, 1, wait_ms);
        if (ready < 0 && errno == EINTR) continue;
        if (ready < 0) { perror("poll"); return 1; }
        if (!ready) {
            if (last_wait && !stopping) {
                if (puts(stale ? "{\"error\":\"stale\"}" : "{\"error\":\"idle\"}") < 0 ||
                    fflush(stdout)) return 1;
                reported = true;
            }
            continue;
        }
        ssize_t count = read(fd, block, sizeof block);
        if (count < 0 && (errno == EINTR || errno == EAGAIN)) continue;
        if (count < 0) { perror("read"); return 1; }
        if (!count) {
            if (n && (puts("{\"error\":\"truncated\"}") < 0 || fflush(stdout))) return 1;
            if (!serial) return 0;
            fputs("Serial input disconnected.\n", stderr);
            return 1;
        }
        bool sampled = false;
        for (ssize_t i = 0; i < count && !stopping; ++i) {
            if (block[i] == '\n') {
                if (report(line, n, overflow, &sampled) < 0 || fflush(stdout)) return 1;
                n = 0;
                overflow = false;
            } else if (n < sizeof line) {
                line[n++] = block[i];
            } else {
                // Discard the whole frame, including any valid-looking suffix.
                overflow = true;
            }
        }
        if (!stale || sampled) {
            deadline = 0;
            reported = false;
        }
    }
    return 0;
}

static speed_t baud_rate(const char *text) {
    if (!strcmp(text, "9600")) return B9600;
    if (!strcmp(text, "19200")) return B19200;
    if (!strcmp(text, "38400")) return B38400;
    if (!strcmp(text, "57600")) return B57600;
    if (!strcmp(text, "115200")) return B115200;
    return 0;
}

static int configure(int fd, struct termios *saved, speed_t speed) {
    if (tcgetattr(fd, saved) < 0) return -1;
    struct termios raw = *saved;
    cfmakeraw(&raw);
    raw.c_cflag &= ~(CSTOPB | CRTSCTS);
    raw.c_cflag |= CLOCAL | CREAD;
    raw.c_iflag = 0;
    raw.c_cc[VMIN] = 1;
    raw.c_cc[VTIME] = 0;
    if (cfsetispeed(&raw, speed) || cfsetospeed(&raw, speed)) return -1;
    return tcsetattr(fd, TCSAFLUSH, &raw);
}

static int interval(const char *text) {
    if (*text < '1' || *text > '9') return 0;
    int value = 0;
    for (; *text; ++text) {
        if (*text < '0' || *text > '9') return 0;
        value = value * 10 + (*text - '0');
        if (value > 60000) return 0;
    }
    return value;
}

static int usage(void) {
    fputs("Usage: monitor [--device /dev/ttyUSB0 [--baud 9600|19200|38400|57600|115200]] "
          "[--idle-ms 1..60000 | --stale-ms 1..60000]\n", stderr);
    return 2;
}

int main(int argc, char **argv) {
    const char *device = NULL;
    speed_t speed = 0;
    int timeout_ms = 0;
    bool stale = false;
    for (int i = 1; i < argc; i += 2) {
        if (i + 1 == argc) return usage();
        if (!strcmp(argv[i], "--device") && !device) {
            device = argv[i + 1];
        } else if (!strcmp(argv[i], "--baud") && !speed) {
            speed = baud_rate(argv[i + 1]);
            if (!speed) return usage();
        } else if (!timeout_ms && (!strcmp(argv[i], "--idle-ms") || !strcmp(argv[i], "--stale-ms"))) {
            stale = !strcmp(argv[i], "--stale-ms");
            timeout_ms = interval(argv[i + 1]);
            if (!timeout_ms) return usage();
        } else {
            return usage();
        }
    }
    if (speed && !device) return usage();
    if (!speed) speed = B9600;
    struct sigaction action = { .sa_handler = stop };
    sigemptyset(&action.sa_mask);
    if (sigaction(SIGINT, &action, NULL) || sigaction(SIGTERM, &action, NULL) ||
        signal(SIGPIPE, SIG_IGN) == SIG_ERR) {
        perror("signals");
        return 1;
    }
    if (!device) return monitor(STDIN_FILENO, false, timeout_ms, stale);
    int fd = open(device, O_RDONLY | O_NOCTTY | O_NONBLOCK | O_CLOEXEC);
    if (fd < 0) { perror("open"); return 1; }
    struct termios saved;
    if (configure(fd, &saved, speed) < 0) {
        perror("serial settings");
        close(fd);
        return 1;
    }
    // A driver can accept only some of the requested changes.
    struct termios active;
    int status = 1;
    if (tcgetattr(fd, &active) < 0) {
        perror("read serial settings");
    } else if (cfgetispeed(&active) != speed || cfgetospeed(&active) != speed) {
        fputs("Serial speed did not match.\n", stderr);
    } else {
        fputs("Serial input ready.\n", stderr);
        status = monitor(fd, true, timeout_ms, stale);
    }
    if (tcsetattr(fd, TCSANOW, &saved) < 0) {
        perror("restore serial settings");
        status = 1;
    }
    close(fd);
    return status;
}
