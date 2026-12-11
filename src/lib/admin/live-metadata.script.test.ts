import { describe, expect, it } from "vitest";

import { seedDisplayMetadata } from "@/lib/admin/display-metadata";

const enabled = process.env.FORMAKUB_LIVE_METADATA === "1";

describe.skipIf(!enabled)("live display metadata", () => {
  it("обновляет определения строк для v2", async () => {
    const metadata = await seedDisplayMetadata({
      actorId: "owner:live",
      actorRole: "owner",
    });
    expect(Object.keys(metadata.lineDefinitions).length).toBeGreaterThan(40);
  }, 60_000);
});
