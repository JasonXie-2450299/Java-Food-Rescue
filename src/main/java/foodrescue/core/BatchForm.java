package foodrescue.core;

import jakarta.validation.constraints.*;
import java.time.Instant;

public record BatchForm(
        @NotBlank @Size(max=50) String title,
        @NotBlank @Pattern(regexp="bread|coffee|meal|fruit|dessert|salad") String category,
        @NotBlank @Size(max=300) String description,
        @NotBlank @Size(max=150) String allergens,
        @Min(1) @Max(1000000) int priceCents,
        @Min(1) @Max(1000000) int originalPriceCents,
        @Min(1) @Max(300) int capacity,
        @NotNull Instant closeAt, @NotNull Instant pickupStart, @NotNull Instant pickupEnd) {

    public Batch toEntity(long storeId, Instant now) {
        if (priceCents>originalPriceCents)
            throw new RuleViolation(400,"INVALID_PRICE","预订价不能高于原价");
        if (!now.isBefore(closeAt) || closeAt.isAfter(pickupStart) || !pickupStart.isBefore(pickupEnd))
            throw new RuleViolation(400,"INVALID_WINDOW","截止时间须晚于现在，且不得晚于取餐开始时间，取餐结束须晚于开始时间");
        Batch b=new Batch();
        b.storeId=storeId;
        b.title=title.strip();
        b.category=category;
        b.description=description.strip();
        b.allergens=allergens.strip();
        b.priceCents=priceCents;
        b.originalPriceCents=originalPriceCents;
        b.capacity=capacity;
        b.closeAt=closeAt;
        b.pickupStart=pickupStart;
        b.pickupEnd=pickupEnd;
        return b;
    }
}
