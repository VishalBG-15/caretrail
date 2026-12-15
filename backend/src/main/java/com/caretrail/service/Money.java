package com.caretrail.service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.text.NumberFormat;
import java.util.Locale;

/** INR money helpers: scale-2 arithmetic and Indian-grouped display strings (e.g. ₹5,00,000.00). */
public final class Money {

    private static final Locale INDIA = Locale.forLanguageTag("en-IN");

    private Money() {
    }

    public static BigDecimal of(BigDecimal value) {
        return value == null ? zero() : value.setScale(2, RoundingMode.HALF_UP);
    }

    public static BigDecimal of(long value) {
        return BigDecimal.valueOf(value).setScale(2, RoundingMode.HALF_UP);
    }

    public static BigDecimal zero() {
        return BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
    }

    /** Amount the insurer pays after a co-pay of {@code copayPercentage}% is deducted. */
    public static BigDecimal afterCopay(BigDecimal billed, int copayPercentage) {
        BigDecimal factor = BigDecimal.valueOf(100L - copayPercentage);
        return billed.multiply(factor).divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_UP);
    }

    public static String format(BigDecimal value) {
        NumberFormat format = NumberFormat.getCurrencyInstance(INDIA);
        format.setMinimumFractionDigits(2);
        format.setMaximumFractionDigits(2);
        return format.format(of(value));
    }
}
