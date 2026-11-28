ALTER TABLE "order_items"
ADD COLUMN "sourceCartItemId" UUID,
ADD COLUMN "sourceCartItemUpdatedAt" TIMESTAMP(3);