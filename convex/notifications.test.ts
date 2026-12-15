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
  });
});
