// Linux host for a read-only, newline-delimited temperature stream.
#define _DEFAULT_SOURCE
#include "blasto.h"
#include <errno.h>
#include <fcntl.h>
#include <poll.h>
#include <signal.h>
#include <stdbool.h>
#include <stdio.h>
#include <string.h>
#include <termios.h>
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

static int report(const char *line, size_t n, bool overflow) {
    int degrees;
    if (overflow) return puts("{\"error\":\"too_long\"}");
    if (!parse(line, n, &degrees)) return puts("{\"error\":\"syntax\"}");
    BlastoResult result = blasto_v1_i16_to_u8_warning(BLASTO_ABI_VERSION, degrees);
    if (result.status != BLASTO_OK || result.value < 0 || result.value > 2) {
        fputs("Temperature rule failed.\n", stderr);
        return -1;
    }
    if (result.value == 2) return puts("{\"error\":\"range\"}");
    return printf("{\"celsius\":%d,\"warning\":%s}\n", degrees, result.value ? "true" : "false");
}

static int monitor(int fd, bool serial) {
    struct pollfd input = { .fd = fd, .events = POLLIN };
    char block[256], line[7]; // Longest valid payload is T=-999 followed by CR.
    size_t n = 0;
    bool overflow = false;
    while (!stopping) {
        int ready = poll(&input, 1, 500);
        if (ready < 0 && errno == EINTR) continue;
        if (ready < 0) { perror("poll"); return 1; }
        if (!ready) continue;
        ssize_t count = read(fd, block, sizeof block);
        if (count < 0 && (errno == EINTR || errno == EAGAIN)) continue;
        if (count < 0) { perror("read"); return 1; }
        if (!count) {
            if (n && (puts("{\"error\":\"truncated\"}") < 0 || fflush(stdout))) return 1;
            if (!serial) return 0;
            fputs("Serial input disconnected.\n", stderr);
            return 1;
        }
        for (ssize_t i = 0; i < count && !stopping; ++i) {
            if (block[i] == '\n') {
                if (report(line, n, overflow) < 0 || fflush(stdout)) return 1;
                n = 0;
                overflow = false;
            } else if (n < sizeof line) {
                line[n++] = block[i];
            } else {
                // Discard the whole frame, including any valid-looking suffix.
                overflow = true;
            }
        }
    }
    return 0;
}

static int configure(int fd, struct termios *saved) {
    if (tcgetattr(fd, saved) < 0) return -1;
    struct termios raw = *saved;
    cfmakeraw(&raw);
    raw.c_cflag &= ~(CSTOPB | CRTSCTS);
    raw.c_cflag |= CLOCAL | CREAD;
    raw.c_iflag = 0;
    raw.c_cc[VMIN] = 1;
    raw.c_cc[VTIME] = 0;
    if (cfsetispeed(&raw, B9600) || cfsetospeed(&raw, B9600)) return -1;
    return tcsetattr(fd, TCSAFLUSH, &raw);
}

int main(int argc, char **argv) {
    if (argc != 1 && (argc != 3 || strcmp(argv[1], "--device"))) {
        fputs("Usage: monitor [--device /dev/ttyUSB0]\n", stderr);
        return 2;
    }
    struct sigaction action = { .sa_handler = stop };
    sigemptyset(&action.sa_mask);
    if (sigaction(SIGINT, &action, NULL) || sigaction(SIGTERM, &action, NULL) ||
        signal(SIGPIPE, SIG_IGN) == SIG_ERR) {
        perror("signals");
        return 1;
    }
    if (argc == 1) return monitor(STDIN_FILENO, false);
    int fd = open(argv[2], O_RDONLY | O_NOCTTY | O_NONBLOCK | O_CLOEXEC);
    if (fd < 0) { perror("open"); return 1; }
    struct termios saved;
    if (configure(fd, &saved) < 0) {
        perror("serial settings");
        close(fd);
        return 1;
    }
    fputs("Serial input ready.\n", stderr);
    int status = monitor(fd, true);
    if (tcsetattr(fd, TCSANOW, &saved) < 0) {
        perror("restore serial settings");
        status = 1;
    }
    close(fd);
    return status;
}
