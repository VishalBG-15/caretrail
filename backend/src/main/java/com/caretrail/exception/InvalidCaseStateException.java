package com.caretrail.exception;

/** Thrown when a state-machine transition is attempted from an illegal status. Mapped to HTTP 409. */
public class InvalidCaseStateException extends RuntimeException {

    public InvalidCaseStateException(String message) {
        super(message);
    }
}
