package com.caretrail.exception;

/** Thrown when a request is well-formed but violates a business rule. Mapped to HTTP 400. */
public class BusinessValidationException extends RuntimeException {

    public BusinessValidationException(String message) {
        super(message);
    }
}
