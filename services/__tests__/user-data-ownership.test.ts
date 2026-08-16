import { beforeEach, describe, expect, it, vi } from "vitest";

const database = vi.hoisted(() => ({
  task: { updateMany: vi.fn(), deleteMany: vi.fn() },
  goal: { updateMany: vi.fn(), deleteMany: vi.fn() },
  personalEvent: { updateMany: vi.fn(), deleteMany: vi.fn() },
  meeting: { updateMany: vi.fn(), deleteMany: vi.fn() },
  assignment: { updateMany: vi.fn(), deleteMany: vi.fn() },
}));

vi.mock("@/lib/prisma", () => ({ prisma: database }));

import {
  deleteGoal,
  deleteMeeting,
  deletePersonalEvent,
  deleteTask,
  deleteUserAssignment,
  updateGoal,
  updateMeeting,
  updatePersonalEvent,
  updateTask,
  updateUserAssignment,
} from "../user-data-service";

describe("user-created record ownership", () => {
  beforeEach(() => vi.clearAllMocks());

  it.each([
    ["task", () => updateTask("user-a", "record-b", { title: "blocked" }), () => deleteTask("user-a", "record-b")],
    ["goal", () => updateGoal("user-a", "record-b", { title: "blocked" }), () => deleteGoal("user-a", "record-b")],
    ["personalEvent", () => updatePersonalEvent("user-a", "record-b", { title: "blocked" }), () => deletePersonalEvent("user-a", "record-b")],
    ["meeting", () => updateMeeting("user-a", "record-b", { title: "blocked" }), () => deleteMeeting("user-a", "record-b")],
    ["assignment", () => updateUserAssignment("user-a", "record-b", { title: "blocked" }), () => deleteUserAssignment("user-a", "record-b")],
  ] as const)("scopes %s updates and deletes to the authenticated owner", async (model, update, remove) => {
    database[model].updateMany.mockResolvedValue({ count: 0 });
    database[model].deleteMany.mockResolvedValue({ count: 0 });
    await update();
    await remove();
    expect(database[model].updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ id: "record-b", userId: "user-a" }) }));
    expect(database[model].deleteMany).toHaveBeenCalledWith({ where: expect.objectContaining({ id: "record-b", userId: "user-a" }) });
  });
});
