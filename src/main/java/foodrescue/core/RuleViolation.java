package foodrescue.core;

import java.time.Instant;

public final class RuleViolation extends RuntimeException {
    public final int httpStatus;
    public final String code;
    public final Instant resumeAt;

    public RuleViolation(int status, String code, String message) {
        this(status, code, message, null);
    }

    public RuleViolation(int status, String code, String message, Instant resumeAt) {
        super(message);
        this.httpStatus = status;
        this.code = code;
        this.resumeAt = resumeAt;
    }
}
