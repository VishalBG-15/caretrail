package com.caretrail.exception;

/** The password was right but the account is waiting for approval or has been deactivated. Mapped to HTTP 403. */
public class AccountNotActiveException extends RuntimeException {

    public AccountNotActiveException(String message) {
        super(message);
    }
}
