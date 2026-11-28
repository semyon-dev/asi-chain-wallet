import {
    deployPhloError,
    parseValidatorPhloStatus,
    WALLET_SHARD_ID,
} from "../validatorPhlo";

const minimum = "100000000000";

describe("validator Phlo status", () => {
    it("reads the exact minimum, cap and shard from a status response", () => {
        expect(
            parseValidatorPhloStatus({
                minPhloPrice: minimum,
                maxPhloLimit: 20000000,
                shardId: "root",
            }),
        ).toEqual({
            minPhloPrice: minimum,
            maxPhloLimit: "20000000",
            shardId: "root",
        });
        expect(
            parseValidatorPhloStatus({
                minPhloPrice: minimum,
                maxPhloLimit: null,
                shardId: "root",
            }).maxPhloLimit,
        ).toBeNull();
    });

    it.each([undefined, null, 0, "0", "01", "-1", "1e11"])(
        "rejects an invalid minimum %s",
        (minPhloPrice) => {
            expect(() =>
                parseValidatorPhloStatus({ minPhloPrice, shardId: "root" }),
            ).toThrow();
        },
    );

    it("blocks a deploy the validator would refuse with 400", () => {
        const status = {
            minPhloPrice: minimum,
            maxPhloLimit: "20000000",
            shardId: WALLET_SHARD_ID,
        };
        const maximumPrice = (1n << 256n) - 1n;

        expect(
            deployPhloError({
                phloPrice: "1",
                phloLimit: 20000000,
                maximumPrice,
                status,
            }),
        ).toContain("at least");
        expect(
            deployPhloError({
                phloPrice: minimum,
                phloLimit: 20000001,
                maximumPrice,
                status,
            }),
        ).toContain("caps");
        expect(
            deployPhloError({
                phloPrice: minimum,
                phloLimit: 20000000,
                maximumPrice,
                status: { ...status, shardId: "other" },
            }),
        ).toContain("shard");
        expect(
            deployPhloError({
                phloPrice: minimum,
                phloLimit: 20000000,
                maximumPrice,
                status,
            }),
        ).toBeUndefined();
        expect(
            deployPhloError({
                phloPrice: "9007199254740993",
                phloLimit: 20000000,
                maximumPrice,
                status,
            }),
        ).toBeUndefined();
    });
});
