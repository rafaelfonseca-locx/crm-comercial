import { describe, expect, it } from "vitest";
import { campaignAttribution } from "./attribution.js";

const t = (source: string, campaign: string) => ({ source, medium: null, campaign });

describe("origem por campanha", () => {
	it("separa primeiro e último toque", () => {
		const rows = campaignAttribution([
			{ status: "WON", amount: 1000, touches: [t("google", "a"), t("rd-email", "nutricao")] },
			{ status: "OPEN", amount: 0, touches: [t("google", "a")] },
			{ status: "DECLINED", amount: 0, touches: [] },
		]);
		const google = rows.find((r) => r.label === "google · a");
		expect(google).toMatchObject({ firstCreated: 2, firstWon: 1, firstWonAmount: 1000, lastCreated: 1, lastWon: 0 });
		expect(rows.find((r) => r.label === "rd-email · nutricao")).toMatchObject({ firstCreated: 0, lastWon: 1 });
		expect(rows.find((r) => r.label === "Sem origem")).toMatchObject({ firstCreated: 1, lastCreated: 1 });
	});
});
