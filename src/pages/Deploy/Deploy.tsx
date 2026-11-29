import React, { useLayoutEffect, useRef, useState } from "react";
import { useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import styled from "styled-components";
import {
    isIntegerInRange,
    MAX_CLASSIC_PHLO_PRICE,
    MAX_UINT256,
    NodeApiProfile,
} from "@asichain/asi-wallet-sdk";
import {
    PHLO_PARAMETERS_POLLING_INTERVAL_MS,
    useGetValidatorPhloParametersQuery,
} from "store/WalletsStore/api";
import { deployPriceError } from "utils/deployPrice";
import { WALLET_SHARD_ID } from "utils/validatorPhlo";
import { RootState } from "store";
import {
    selectAccountById,
    selectSelectedAccountId,
    selectSelectedNetwork,
    selectSelectedNetworkRevision,
} from "store/WalletsStore";
import { selectIsNetworkOperationPending } from "store/NetworkActivity";
import {
    Card,
    CardHeader,
    CardTitle,
    CardContent,
    Button,
    Input,
} from "components";
import { Select } from "components/Select";
import { ISelectOption } from "components/Select/Select";
import { DeployLiteModeWidget } from "components/DeployLiteModeWidget";
import { DeployProModeWidget } from "components/DeployProModeWidget";
import {
    formatGroupedInteger,
    stripIntegerGrouping,
} from "utils/formatNumbers";

const DeployContainer = styled.div`
    width: 100%;
`;

const ModePanel = styled.div<{ $active: boolean }>`
    display: ${({ $active }) => ($active ? "block" : "none")};
`;

const DeployHeader = styled.div`
    display: flex;
    align-items: flex-start;
    width: 100%;
    flex-wrap: wrap;
    gap: ${({ theme }) => theme.spacing["3xl"]};
    margin-bottom: ${({ theme }) => theme.spacing["4xl"]};

    @media (max-width: ${({ theme }) => theme.breakpoints.laptop}) {
        flex-direction: column;
        align-items: stretch;
    }
`;

const DeployFields = styled.div`
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    align-items: start;
    gap: ${({ theme }) => theme.spacing.xl};
    flex: 1 1 560px;

    @media (max-width: ${({ theme }) => theme.breakpoints.laptop}) {
        grid-template-columns: minmax(0, 1fr);
        width: 100%;
    }
`;

const DeployField = styled.div`
    display: flex;
    flex-direction: column;
    min-width: 0;
`;

// Keeps every control on one row aligned, including when the Phlo Price
// field carries a validator hint under it.
const FieldHelper = styled.span`
    display: block;
    min-height: ${({ theme }) =>
        `calc(${theme.typography.lineHeight.xs} + ${theme.control.labelGap})`};
    margin-top: ${({ theme }) => theme.control.labelGap};
    color: ${({ theme }) => theme.text.secondary};
    font-size: ${({ theme }) => theme.typography.size.xs};
    line-height: ${({ theme }) => theme.typography.lineHeight.xs};
`;

const DeployActions = styled.div`
    padding-top: ${({ theme }) =>
        `calc(${theme.typography.lineHeight.sm} + ${theme.control.labelGap})`};

    @media (max-width: ${({ theme }) => theme.breakpoints.laptop}) {
        padding-top: 0;
        width: 100%;
    }
`;

const Label = styled.label`
    display: block;
    margin-bottom: ${({ theme }) => theme.control.labelGap};
    font-size: ${({ theme }) => theme.typography.size.sm};
    font-weight: 500;
    line-height: ${({ theme }) => theme.typography.lineHeight.sm};
    color: ${({ theme }) => theme.text.primary};
`;

enum DeployPageMods {
    LITE = "lite",
    PRO = "pro",
}

const DEFAULT_PHLO_LIMIT = "20000000";

const deployPageModsOptions: ISelectOption[] = [
    {
        id: DeployPageMods.LITE,
        value: DeployPageMods.LITE,
        label: "Lite mode",
    },
    {
        id: DeployPageMods.PRO,
        value: DeployPageMods.PRO,
        label: "Pro mode",
    },
];

type TDeployModeWidget = React.FC<{
    phloLimit: string;
    phloPrice: string;
    isActive?: boolean;
    children: React.ReactNode;
}> & {
    Actions: React.FC;
    Board: React.FC;
};

const deployWidgetsByMode: Record<DeployPageMods, TDeployModeWidget> = {
    [DeployPageMods.LITE]: DeployLiteModeWidget,
    [DeployPageMods.PRO]: DeployProModeWidget,
};

export const Deploy: React.FC = () => {
    const navigate = useNavigate();
    const network = useSelector(selectSelectedNetwork);
    const networkKey = useSelector(selectSelectedNetworkRevision);
    const { currentData, isError } = useGetValidatorPhloParametersQuery(networkKey, {
        skip: !network.validatorUrl,
        pollingInterval: PHLO_PARAMETERS_POLLING_INTERVAL_MS,
    });
    const minimum = isError ? undefined : currentData?.minPhloPrice;
    const shardMismatch =
        !!currentData && currentData.shardId !== WALLET_SHARD_ID
            ? `The validator runs shard "${currentData.shardId}". This wallet signs ${WALLET_SHARD_ID} deploys.`
            : undefined;
    const statusError = isError || !network.validatorUrl
        ? "Validator Phlo parameters are unavailable."
        : shardMismatch;
    const [override, setOverride] = useState<{ network: string; price: string } | null>(null);
    const proPrice = override?.network === networkKey ? override.price : null;
    const maximum =
        network.nodeApiProfile === NodeApiProfile.RUST
            ? MAX_UINT256
            : MAX_CLASSIC_PHLO_PRICE;
    const selectedAccountId = useSelector(selectSelectedAccountId);
    const selectedAccount = useSelector((state: RootState) =>
        selectedAccountId ? selectAccountById(state, selectedAccountId) : null,
    );
    const isChainOperationPending = useSelector(selectIsNetworkOperationPending);

    const [selectedMode, setSelectedMode] = useState<DeployPageMods>(
        DeployPageMods.LITE,
    );
    const [hasOpenedPro, setHasOpenedPro] = useState(false);
    const [limitOverride, setLimitOverride] = useState<{ network: string; limit: string } | null>(null);
    const validatorCap = BigInt(currentData?.maxPhloLimit ?? Number.MAX_SAFE_INTEGER);
    const maxPhloLimit = validatorCap < BigInt(Number.MAX_SAFE_INTEGER)
        ? Number(validatorCap)
        : Number.MAX_SAFE_INTEGER;
    const phloLimit = limitOverride?.network === networkKey
        ? limitOverride.limit
        : String(Math.min(Number(DEFAULT_PHLO_LIMIT), maxPhloLimit));
    const modeFocusPendingRef = useRef(false);

    useLayoutEffect(() => {
        if (!modeFocusPendingRef.current) return;
        modeFocusPendingRef.current = false;
        document.getElementById(`deploy-mode-selector-${selectedMode}-button`)?.focus();
    }, [selectedMode]);

    const numericPhloLimit = Number(phloLimit.trim());
    const phloLimitError = isIntegerInRange(
        numericPhloLimit,
        1,
        maxPhloLimit,
    )
        ? undefined
        : `Enter a whole Phlo Limit from 1 to ${maxPhloLimit}.`;

    const changeMode = (mode: string): void => {
        if (isChainOperationPending || mode === selectedMode) return;
        modeFocusPendingRef.current = true;
        if (mode === DeployPageMods.PRO) setHasOpenedPro(true);
        setSelectedMode(mode as DeployPageMods);
    };

    if (!selectedAccount) {
        return (
            <DeployContainer>
                <Card>
                    <CardContent>
                        <p>Please select an account first.</p>
                        <Button onClick={() => navigate("/accounts")}>
                            Select Account
                        </Button>
                    </CardContent>
                </Card>
            </DeployContainer>
        );
    }

    return (
        <DeployContainer className="deploy-container">
            {Object.entries(deployWidgetsByMode)
                .filter(([mode]) => mode === DeployPageMods.LITE || hasOpenedPro)
                .map(([mode, ModeWidget]) => {
                    const lite = mode === DeployPageMods.LITE;
                    const phloPrice = (lite ? minimum : proPrice ?? minimum) ?? "";
                    const priceError = minimum
                        ? deployPriceError(phloPrice, minimum, maximum)
                        : statusError;
                    return (
                    <ModePanel
                        key={mode}
                        $active={selectedMode === mode}
                        aria-hidden={selectedMode !== mode}
                    >
                        <ModeWidget
                            phloLimit={phloLimit}
                            phloPrice={minimum && !priceError ? phloPrice : ""}
                            isActive={selectedMode === mode}
                        >
                            <Card>
                                <CardHeader>
                                    <CardTitle>Deploy Rholang Contract</CardTitle>
                                </CardHeader>
                                <CardContent>
                                    <DeployHeader>
                                        <DeployFields>
                                            <DeployField>
                                                <Label id={`deploy-mode-selector-label-${mode}`}>
                                                    Mode
                                                </Label>
                                                <Select
                                                    id={`deploy-mode-selector-${mode}`}
                                                    aria-labelledby={`deploy-mode-selector-label-${mode}`}
                                                    value={selectedMode}
                                                    onChange={changeMode}
                                                    disabled={isChainOperationPending}
                                                    placeholder="Select mode"
                                                    options={deployPageModsOptions}
                                                />
                                                <FieldHelper aria-hidden="true" />
                                            </DeployField>
                                            <DeployField>
                                                <Input
                                                    id={mode === DeployPageMods.LITE ? "deploy-phlo-limit-input" : "deploy-phlo-limit-input-pro"}
                                                    className="deploy-phlo-limit-input text-3"
                                                    wrapperStyle={{ marginBottom: 0 }}
                                                    label="Phlo Limit"
                                                    value={formatGroupedInteger(phloLimit)}
                                                    error={phloLimitError}
                                                    fullWidth
                                                    onChange={(event) => setLimitOverride({ network: networkKey, limit: stripIntegerGrouping(event.target.value) })}
                                                    type="text"
                                                    inputMode="numeric"
                                                    autoComplete="off"
                                                />
                                                <FieldHelper aria-hidden="true" />
                                            </DeployField>
                                            <DeployField>
                                                <Input
                                                    id={mode === DeployPageMods.LITE ? "deploy-phlo-price-input" : "deploy-phlo-price-input-pro"}
                                                    className="deploy-phlo-price-input text-3"
                                                    wrapperStyle={{ marginBottom: 0 }}
                                                    label="Phlo Price"
                                                    error={priceError}
                                                    onChange={lite ? undefined : (event) => setOverride({ network: networkKey, price: stripIntegerGrouping(event.target.value) })}
                                                    value={formatGroupedInteger(phloPrice)}
                                                    fullWidth
                                                    type="text"
                                                    inputMode="numeric"
                                                    readOnly={lite}
                                                    disabled={!minimum || isChainOperationPending}
                                                />
                                                <FieldHelper>
                                                    {minimum
                                                        ? `Validator minimum: ${formatGroupedInteger(minimum)}`
                                                        : priceError
                                                          ? ""
                                                          : "Reading validator minimum..."}
                                                </FieldHelper>
                                            </DeployField>
                                        </DeployFields>
                                        <DeployActions>
                                            <ModeWidget.Actions />
                                        </DeployActions>
                                    </DeployHeader>
                                    <ModeWidget.Board />
                                </CardContent>
                            </Card>
                        </ModeWidget>
                    </ModePanel>
                    );
                })}
        </DeployContainer>
    );
};
