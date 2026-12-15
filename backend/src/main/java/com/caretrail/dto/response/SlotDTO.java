package com.caretrail.dto.response;

/** One appointment slot of a doctor on a given day. {@code time} is HH:mm. */
public record SlotDTO(String time, boolean available) {
}
