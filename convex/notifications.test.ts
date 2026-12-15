import { describe, expect, it } from "vitest";
import { api, internal } from "./_generated/api";
import { expectConvexError, seedWorld } from "./test.setup";

describe("notifications: email delivery & org settings", () => {
  it("saves org notification settings and records SKIPPED when RESEND_API_KEY is unset", async () => {
    const { t, a } = await seedWorld();

    await expectConvexError(
      a.as.ADMIN.mutation(api.notifications.sendTestNotification, { organizationId: a.orgId }),
      /Enable email notifications/
    );

    await a.as.ADMIN.mutation(api.organizations.updateOrganization, {
      id: a.orgId,
      emailNotificationsEnabled: true,
      notificationEmail: "ops@example.com",
    });

    const res = await t.action(internal.notifications.sendAlertEmail, {
      organizationId: a.orgId,
      recipient: "ops@example.com",
      subject: "Low Stock Alert",
      body: "Item is low on stock.",
    });
    expect(res.status).toBe("SKIPPED");

    const deliveries = await a.as.MANAGER.query(api.notifications.listNotificationDeliveries, {
      organizationId: a.orgId,
    });
    expect(deliveries).toHaveLength(1);
    expect(deliveries[0].status).toBe("SKIPPED");
    expect(deliveries[0].recipient).toBe("ops@example.com");

    // Opt-out blocks test notification
    await a.as.ADMIN.mutation(api.organizations.updateOrganization, {
      id: a.orgId,
      emailNotificationsEnabled: false,
    });
    await expectConvexError(
      a.as.ADMIN.mutation(api.notifications.sendTestNotification, { organizationId: a.orgId }),
      /Enable email notifications/
    );

    // Delivery status FAILED & SENT are recorded and queryable
    await t.mutation(internal.notifications.recordNotificationDelivery, {
      organizationId: a.orgId,
      channel: "email",
      recipient: "ops@example.com",
      subject: "Retry Alert",
      status: "FAILED",
      error: "HTTP 502",
    });
    const after = await a.as.MANAGER.query(api.notifications.listNotificationDeliveries, {
      organizationId: a.orgId,
    });
    expect(after).toHaveLength(2);
    expect(after.some((d) => d.status === "FAILED" && d.error === "HTTP 502")).toBe(true);
  });
});
