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
        @NotNull Instant closeAt, @NotNull Instant pickupStart, @NotNull Instant pickupEnd,
        Instant openAt) {

    public BatchForm(String title, String category, String description, String allergens, int priceCents,
            int originalPriceCents, int capacity, Instant closeAt, Instant pickupStart, Instant pickupEnd) {
        this(title,category,description,allergens,priceCents,originalPriceCents,capacity,
                closeAt,pickupStart,pickupEnd,null);
    }

    public Batch toEntity(long storeId, Instant now) {
        if (priceCents>originalPriceCents)
            throw new RuleViolation(400,"INVALID_PRICE","预订价不能高于原价");
        if (!now.isBefore(closeAt) || closeAt.isAfter(pickupStart) || !pickupStart.isBefore(pickupEnd))
            throw new RuleViolation(400,"INVALID_WINDOW","预订截止时间须晚于现在，推荐取餐时间不得早于预订截止时间，取餐截止时间须晚于推荐取餐时间");
        if (openAt!=null && !openAt.isBefore(closeAt))
            throw new RuleViolation(400,"INVALID_WINDOW","开始预订时间须早于预订截止时间");
        Batch b=new Batch();
        b.storeId=storeId;
        b.title=title.strip();
        b.category=category;
        b.description=description.strip();
        b.allergens=allergens.strip();
        b.priceCents=priceCents;
        b.originalPriceCents=originalPriceCents;
        b.capacity=capacity;
        b.openAt=openAt;
        b.closeAt=closeAt;
        b.pickupStart=pickupStart;
        b.pickupEnd=pickupEnd;
        return b;
    }
}
