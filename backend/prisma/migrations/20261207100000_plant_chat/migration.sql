-- CreateEnum
CREATE TYPE "PlantChatRole" AS ENUM ('USER', 'ASSISTANT');

-- CreateEnum
CREATE TYPE "PlantChatProposalKind" AS ENUM ('REMINDER', 'STORY_ENTRY', 'DIAGNOSIS');

-- CreateEnum
CREATE TYPE "PlantChatProposalStatus" AS ENUM ('PENDING', 'ACCEPTED', 'DISMISSED');

-- AlterEnum
ALTER TYPE "TaskSource" ADD VALUE 'AI_CHAT';

-- CreateTable
CREATE TABLE "plant_chats" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "tree_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "plant_chats_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plant_chat_turns" (
    "id" TEXT NOT NULL,
    "chat_id" TEXT NOT NULL,
    "role" "PlantChatRole" NOT NULL,
    "text" TEXT NOT NULL,
    "photo_keys" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "plant_chat_turns_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plant_chat_proposals" (
    "id" TEXT NOT NULL,
    "chat_id" TEXT NOT NULL,
    "turn_id" TEXT NOT NULL,
    "kind" "PlantChatProposalKind" NOT NULL,
    "payload" JSONB NOT NULL,
    "status" "PlantChatProposalStatus" NOT NULL DEFAULT 'PENDING',
    "result_id" TEXT,
    "decided_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "plant_chat_proposals_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "plant_chats_tree_id_updated_at_idx" ON "plant_chats"("tree_id", "updated_at");

-- CreateIndex
CREATE INDEX "plant_chats_user_id_idx" ON "plant_chats"("user_id");

-- CreateIndex
CREATE INDEX "plant_chat_turns_chat_id_created_at_idx" ON "plant_chat_turns"("chat_id", "created_at");

-- CreateIndex
CREATE INDEX "plant_chat_proposals_chat_id_idx" ON "plant_chat_proposals"("chat_id");

-- AddForeignKey
ALTER TABLE "plant_chats" ADD CONSTRAINT "plant_chats_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plant_chats" ADD CONSTRAINT "plant_chats_tree_id_fkey" FOREIGN KEY ("tree_id") REFERENCES "trees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plant_chat_turns" ADD CONSTRAINT "plant_chat_turns_chat_id_fkey" FOREIGN KEY ("chat_id") REFERENCES "plant_chats"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plant_chat_proposals" ADD CONSTRAINT "plant_chat_proposals_chat_id_fkey" FOREIGN KEY ("chat_id") REFERENCES "plant_chats"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plant_chat_proposals" ADD CONSTRAINT "plant_chat_proposals_turn_id_fkey" FOREIGN KEY ("turn_id") REFERENCES "plant_chat_turns"("id") ON DELETE CASCADE ON UPDATE CASCADE;

