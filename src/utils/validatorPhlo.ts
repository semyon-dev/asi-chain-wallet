import { parsePositivePrice } from "./deployPrice";

/**
 * The shard this wallet signs deploys for. The SDK deploy signer does not take
 * a shard identifier from the network configuration, so a validator on another
 * shard would reject every deploy at admission.
 */
export const WALLET_SHARD_ID = "root";

export interface IValidatorPhloStatus {
    minPhloPrice: string;
    maxPhloLimit: string | null;
    shardId: string;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === "object" && value !== null;

const parseNonNegativeInteger = (value: unknown): bigint | null => {
    if (typeof value === "number" && !Number.isSafeInteger(value)) {
        return null;
    }
    if (typeof value !== "string" && typeof value !== "number") {
        return null;
    }

    const text: string = String(value);

    return /^(0|[1-9]\d*)$/.test(text) ? BigInt(text) : null;
};

export const parseValidatorPhloStatus = (
    value: unknown,
): IValidatorPhloStatus => {
    if (!isRecord(value)) {
        throw new Error("The validator returned an unreadable status");
    }

    const minPhloPrice: string | null = parsePositivePrice(value.minPhloPrice);

    if (!minPhloPrice) {
        throw new Error("The validator returned an invalid minimum Phlo Price");
    }

    let maxPhloLimit: string | null = null;

    if (value.maxPhloLimit !== null && value.maxPhloLimit !== undefined) {
        const parsedCap: bigint | null = parseNonNegativeInteger(
            value.maxPhloLimit,
        );

        if (parsedCap === null) {
            throw new Error("The validator returned an invalid Phlo Limit cap");
        }

        maxPhloLimit = parsedCap.toString();
    }

    const shardId: string =
        typeof value.shardId === "string" && value.shardId.trim()
            ? value.shardId.trim()
            : WALLET_SHARD_ID;

    return { minPhloPrice, maxPhloLimit, shardId };
};

export const readValidatorPhloStatus = async (
    validatorUrl: string,
    signal?: AbortSignal,
): Promise<IValidatorPhloStatus> => {
    // Read the live admission bounds instead of the SDK session cache: a
    // cached price or cap signs a deploy the validator now refuses with 400.
    const url: string = `${validatorUrl.trim().replace(/\/+$/, "")}/api/status`;
    const response: Response = await fetch(url, {
        signal,
        cache: "no-store",
        headers: { Accept: "application/json" },
    });

    if (!response.ok) {
        throw new Error(`Validator status returned HTTP ${response.status}`);
    }

    return parseValidatorPhloStatus(await response.json());
};

export interface IDeployPhloRequest {
    phloPrice: string;
    phloLimit: number;
    maximumPrice: bigint;
    status: IValidatorPhloStatus;
}

const MAX_PHLO_CHARGE: bigint = (1n << 256n) - 1n;

export const deployPhloError = ({
    phloPrice,
    phloLimit,
    maximumPrice,
    status,
}: IDeployPhloRequest): string | undefined => {
    const price: string | null = parsePositivePrice(phloPrice);

    if (!price) {
        return "Enter a whole Phlo Price";
    }

    if (BigInt(price) < BigInt(status.minPhloPrice)) {
        return `The validator requires a Phlo Price of at least ${status.minPhloPrice}`;
    }

    if (BigInt(price) > maximumPrice) {
        return `The signing limit for this network is ${maximumPrice}`;
    }

    if (!Number.isSafeInteger(phloLimit) || phloLimit <= 0) {
        return "Enter a whole Phlo Limit greater than zero";
    }

    if (
        status.maxPhloLimit !== null &&
        BigInt(phloLimit) > BigInt(status.maxPhloLimit)
    ) {
        return `The validator caps the Phlo Limit at ${status.maxPhloLimit}`;
    }

    if (status.shardId !== WALLET_SHARD_ID) {
        return `This wallet signs ${WALLET_SHARD_ID} deploys, but the validator runs shard "${status.shardId}"`;
    }

    if (BigInt(price) * BigInt(phloLimit) > MAX_PHLO_CHARGE) {
        return "The maximum Phlo charge exceeds the network range";
    }
};
