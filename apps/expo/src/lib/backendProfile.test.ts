/**
 * Editing a profile (#48): the name and the avatar are saved independently, so
 * changing one must never clear the other.
 */
import { updateProfile } from "@shutterspace/backend/convex/profile";

type Args = { nickname?: string; avatarKey?: string };

const saved = { _id: "p_me", firebaseUID: "uid_me", nickname: "Mel", avatarKey: "old.jpg" };

/** Runs the mutation against one stored profile and returns the profile afterwards. */
async function update(args: Args) {
    const profile: Record<string, unknown> = { ...saved };
    const ctx = {
        auth: { getUserIdentity: async () => ({ user_id: "uid_me" }) },
        db: {
            query: () => ({ withIndex: () => ({ first: async () => profile }) }),
            // Like Convex: an explicit `undefined` removes the field.
            patch: async (_id: string, fields: Record<string, unknown>) => {
                for (const [field, value] of Object.entries(fields)) {
                    if (value === undefined) delete profile[field];
                    else profile[field] = value;
                }
            },
        },
    };
    const { _handler } = updateProfile as unknown as {
        _handler: (ctx: unknown, args: Args) => Promise<void>;
    };
    await _handler(ctx, args);
    return profile;
}

describe("updateProfile", () => {
    it("keeps the avatar when only the name changes", async () => {
        expect(await update({ nickname: "Melanie" })).toEqual({ ...saved, nickname: "Melanie" });
    });

    it("keeps the avatar when the client sends it as undefined", async () => {
        expect(await update({ nickname: "Melanie", avatarKey: undefined })).toEqual({ ...saved, nickname: "Melanie" });
    });

    it("keeps the name when only the avatar changes", async () => {
        expect(await update({ avatarKey: "new.jpg" })).toEqual({ ...saved, avatarKey: "new.jpg" });
    });

    it("saves both when both change", async () => {
        expect(await update({ nickname: "Melanie", avatarKey: "new.jpg" }))
            .toEqual({ ...saved, nickname: "Melanie", avatarKey: "new.jpg" });
    });
});
