import { useCallback, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { handleRewardsErrorMessage } from '../utils';
import Engine from '../../../../core/Engine';
import { setCandidateSubscriptionId } from '../../../../reducers/rewards';
import { MetaMetricsEvents, useMetrics } from '../../../hooks/useMetrics';
import { UserProfileProperty } from '../../../../util/metrics/UserSettingsAnalyticsMetaData/UserProfileAnalyticsMetaData.types';
import { selectMultichainAccountsState2Enabled } from '../../../../selectors/featureFlagController/multichainAccounts/enabledMultichainAccounts';
import {
  selectAccountGroupsByWallet,
  selectSelectedAccountGroup,
  selectWalletByAccount,
} from '../../../../selectors/multichainAccounts/accountTreeController';
import Routes from '../../../../constants/navigation/Routes';
import { useNavigation } from '@react-navigation/native';

export interface UseOptinResult {
  /**
   * Function to initiate the optin process
   */
  optin: ({
    referralCode,
    isPrefilled,
  }: {
    referralCode?: string;
    isPrefilled?: boolean;
  }) => Promise<void>;

  /**
   * Loading state for optin operation
   */
  optinLoading: boolean;
  /**
   * Error message from optin process
   */
  optinError: string | null;
  /**
   * Function to clear the optin error
   */
  clearOptinError: () => void;
}

export const useOptin = (): UseOptinResult => {
  const accountGroup = useSelector(selectSelectedAccountGroup);
  const [optinError, setOptinError] = useState<string | null>(null);
  const navigation = useNavigation();
  const dispatch = useDispatch();
  const [optinLoading, setOptinLoading] = useState<boolean>(false);
  const { trackEvent, createEventBuilder, addTraitsToUser } = useMetrics();
  const walletSections = useSelector(selectAccountGroupsByWallet);
  const walletByAccount = useSelector(selectWalletByAccount);
  const currentAccountWalletId = useMemo(
    () => (accountGroup ? walletByAccount(accountGroup.id) : null),
    [accountGroup, walletByAccount],
  );
  const currentWalletSection = useMemo(
    () =>
      walletSections?.find(
        (section) => section.wallet.id === currentAccountWalletId?.id,
      ),
    [walletSections, currentAccountWalletId],
  );
  const sideEffectAccountGroupIdToLink = useMemo(
    () => currentWalletSection?.data?.[0]?.id,
    [currentWalletSection],
  );
  const multichainAccountsState2Enabled = useSelector(
    selectMultichainAccountsState2Enabled,
  );

  const handleOptin = useCallback(
    async ({
      referralCode,
      isPrefilled,
    }: {
      referralCode?: string;
      isPrefilled?: boolean;
    }) => {
      if (!accountGroup) {
        return;
      }
      const referred = Boolean(referralCode);
      const metricsProps = {
        referred,
        referral_code_used: referralCode,
        referral_code_input_type: isPrefilled ? 'prefill' : 'manual',
      };
      trackEvent(
        createEventBuilder(MetaMetricsEvents.REWARDS_OPT_IN_STARTED)
          .addProperties(metricsProps)
          .build(),
      );

      try {
        setOptinLoading(true);
        setOptinError(null);

        const subscriptionId = await Engine.controllerMessenger.call(
          'RewardsController:optIn', // for active account group
          referralCode || undefined,
        );
        if (subscriptionId) {
          dispatch(setCandidateSubscriptionId(subscriptionId));
          addTraitsToUser({
            [UserProfileProperty.HAS_REWARDS_OPTED_IN]: UserProfileProperty.ON,
          });
          trackEvent(
            createEventBuilder(MetaMetricsEvents.REWARDS_OPT_IN_COMPLETED)
              .addProperties(metricsProps)
              .build(),
          );
        }
      } catch (error) {
        trackEvent(
          createEventBuilder(MetaMetricsEvents.REWARDS_OPT_IN_FAILED)
            .addProperties(metricsProps)
            .build(),
        );
        const errorMessage = handleRewardsErrorMessage(error);
        setOptinError(errorMessage);
      } finally {
        setOptinLoading(false);
      }

      if (multichainAccountsState2Enabled && sideEffectAccountGroupIdToLink) {
        try {
          if (
            sideEffectAccountGroupIdToLink &&
            sideEffectAccountGroupIdToLink !== accountGroup.id
          ) {
            navigation.navigate(
              Routes.MODAL.REWARDS_OPTIN_ACCOUNT_GROUP_MODAL,
              {
                accountGroupId: accountGroup.id,
                autoLink: true,
              },
            );
          }
        } catch {
          // ignore error, we tried to opt in to rewards for the default account as well.
        }
      }
    },
    [
      accountGroup,
      trackEvent,
      createEventBuilder,
      multichainAccountsState2Enabled,
      sideEffectAccountGroupIdToLink,
      dispatch,
      addTraitsToUser,
      navigation,
    ],
  );

  const clearOptinError = useCallback(() => setOptinError(null), []);

  return {
    optin: handleOptin,
    optinLoading,
    optinError,
    clearOptinError,
  };
};

export default useOptin;
