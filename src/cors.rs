//! Build-time allowlist for public HTTP routes. Only canonical ASCII spellings
//! reach the generated hosts. Reject ambiguous input instead of normalizing it.
use std::net::Ipv4Addr;

pub fn valid_origin(origin: &str) -> bool {
    let (authority, secure) = if let Some(rest) = origin.strip_prefix("https://") {
        (rest, true)
    } else if let Some(rest) = origin.strip_prefix("http://") {
        (rest, false)
    } else {
        return false;
    };
    let host = if authority.ends_with(']') {
        authority
    } else if let Some((host, port)) = authority.rsplit_once(':') {
        let Ok(number) = port.parse::<u16>() else {
            return false;
        };
        let default = if secure { 443 } else { 80 };
        if number == 0 || number == default || number.to_string() != port {
            return false;
        }
        host
    } else {
        authority
    };
    if matches!(host, "localhost" | "127.0.0.1" | "[::1]") {
        return true;
    }
    if !secure || host.len() > 253 {
        return false;
    }
    if let Ok(ip) = host.parse::<Ipv4Addr>() {
        return ip.to_string() == host;
    }
    // An all-letter suffix also excludes alternate numeric IPv4 forms.
    let Some((_, suffix)) = host.rsplit_once('.') else {
        return false;
    };
    suffix.bytes().all(|b| b.is_ascii_lowercase())
        && host.split('.').all(|label| {
            !label.is_empty()
                && label.len() <= 63
                && !label.starts_with('-')
                && !label.ends_with('-')
                && !label.starts_with("xn--")
                && label
                    .bytes()
                    .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')
        })
}
