import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AssignmentCard } from "../assignment-card";

describe("user-controlled card text", () => {
  it("renders script markup as escaped text", () => {
    const payload = "<script>alert(1)</script>";
    const html = renderToStaticMarkup(<AssignmentCard assignment={{
      id: "assignment-1",
      title: payload,
      courseCode: payload,
      courseName: payload,
      dueDate: "2026-08-17",
      dueLabel: "Tomorrow",
      status: "upcoming",
      priority: "low",
    }} />);
    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
  });
});
