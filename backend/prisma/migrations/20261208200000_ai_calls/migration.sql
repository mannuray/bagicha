-- CreateEnum
CREATE TYPE "AiCallOutcome" AS ENUM ('ok', 'error', 'invalid_response');

-- CreateTable
CREATE TABLE "ai_calls" (
    "id" TEXT NOT NULL,
    "feature" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "input_tokens" INTEGER NOT NULL,
    "output_tokens" INTEGER NOT NULL,
    "thinking_tokens" INTEGER NOT NULL,
    "outcome" "AiCallOutcome" NOT NULL,
    "duration_ms" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_calls_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ai_calls_created_at_idx" ON "ai_calls"("created_at");
