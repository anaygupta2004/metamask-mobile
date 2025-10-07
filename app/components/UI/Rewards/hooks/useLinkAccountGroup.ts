import { useCallback, useState } from 'react';
import { useSelector } from 'react-redux';
import { AccountGroupId } from '@metamask/account-api';
import { InternalAccount } from '@metamask/keyring-internal-api';
import { selectInternalAccountsByGroupId } from '../../../../selectors/multichainAccounts/accounts';
import Engine from '../../../../core/Engine';
import Logger from '../../../../util/Logger';
import { OptInStatusDto } from '../../../../core/Engine/controllers/rewards-controller/types';
import { MetaMetricsEvents, useMetrics } from '../../../hooks/useMetrics';
import { deriveAccountMetricProps } from '../utils';
import { IMetaMetricsEvent } from '../../../../core/Analytics';
import useRewardsToast from './useRewardsToast';
import { strings } from '../../../../../locales/i18n';
import { selectAccountGroupsByWallet } from '../../../../selectors/multichainAccounts/accountTreeController';

interface LinkStatusReport {
  success: boolean;
  byAddress: Record<string, boolean>;
}

interface UseLinkAccountGroupResult {
  linkAccountGroup: (
    accountGroupId: AccountGroupId,
  ) => Promise<LinkStatusReport>;
  isLoading: boolean;
  isError: boolean;
}

export const useLinkAccountGroup = (
  showToasts: boolean = true,
): UseLinkAccountGroupResult => {
  const [isLoading, setIsLoading] = useState(false);
  const [isError, setIsError] = useState(false);

  const getAccountsByGroupId = useSelector(selectInternalAccountsByGroupId);
  const accountGroupsByWallet = useSelector(selectAccountGroupsByWallet);
  const { trackEvent, createEventBuilder } = useMetrics();
  const { showToast, RewardsToastOptions } = useRewardsToast();
  const triggerAccountLinkingEvent = useCallback(
    (event: IMetaMetricsEvent, account: InternalAccount) => {
      const accountMetricProps = deriveAccountMetricProps(account);
      trackEvent(
        createEventBuilder(event).addProperties(accountMetricProps).build(),
      );
    },
    [createEventBuilder, trackEvent],
  );

  const linkAccountGroup = useCallback(
    async (accountGroupId: AccountGroupId): Promise<LinkStatusReport> => {
      setIsLoading(true);
      setIsError(false);
      const byAddress: Record<string, boolean> = {};

      const accountGroup = accountGroupsByWallet
        .flatMap((wallet) => wallet.data)
        .find((group) => group.id === accountGroupId);

      try {
        const groupAccounts = getAccountsByGroupId(accountGroupId);

        if (groupAccounts.length === 0) {
          setIsError(true);
          return { success: false, byAddress };
        }

        // Filter to only eligible accounts before processing
        const eligibleAccounts = groupAccounts.filter((account) => {
          try {
            return Engine.controllerMessenger.call(
              'RewardsController:isOptInSupported',
              account,
            );
          } catch (error) {
            Logger.log(
              'useLinkAccountGroup: Failed to check eligibility for account',
              account.address,
              error,
            );
            return false;
          }
        });

        if (eligibleAccounts.length === 0) {
          Logger.log(
            'useLinkAccountGroup: No eligible accounts found in group',
            accountGroupId,
          );
          setIsError(true);
          return { success: false, byAddress };
        }

        // Initialize all accounts as not linked
        groupAccounts.forEach((account) => {
          byAddress[account.address] = false;
        });

        // Only process eligible accounts for opt-in status check
        const addresses = eligibleAccounts.map((account) => account.address);
        const optInResponse: OptInStatusDto =
          await Engine.controllerMessenger.call(
            'RewardsController:getOptInStatus',
            { addresses },
          );

        // Map opt-in status for eligible accounts only
        eligibleAccounts.forEach((account, index) => {
          if (optInResponse.ois[index]) {
            byAddress[account.address] = true;
          }
        });

        const accountsToLink = eligibleAccounts.filter(
          (_, index) => !optInResponse.ois[index],
        );

        if (accountsToLink.length === 0) {
          return { success: true, byAddress };
        }

        for (const account of accountsToLink) {
          try {
            triggerAccountLinkingEvent(
              MetaMetricsEvents.REWARDS_ACCOUNT_LINKING_STARTED,
              account,
            );

            const success = await Engine.controllerMessenger.call(
              'RewardsController:linkAccountToSubscriptionCandidate',
              account,
            );

            byAddress[account.address] = success;
            if (success) {
              triggerAccountLinkingEvent(
                MetaMetricsEvents.REWARDS_ACCOUNT_LINKING_COMPLETED,
                account,
              );
            } else {
              triggerAccountLinkingEvent(
                MetaMetricsEvents.REWARDS_ACCOUNT_LINKING_FAILED,
                account,
              );
            }
          } catch (err) {
            Logger.log(
              'useLinkAccountGroup: Failed to link account',
              account.address,
              err,
            );
            byAddress[account.address] = false;
            triggerAccountLinkingEvent(
              MetaMetricsEvents.REWARDS_ACCOUNT_LINKING_FAILED,
              account,
            );
          }
        }

        const fullySucceeded = Object.values(byAddress).every(
          (status) => status,
        );

        Logger.log('useLinkAccountGroup: Fully succeeded', fullySucceeded);
        if (fullySucceeded) {
          if (showToasts) {
            showToast(
              RewardsToastOptions.success(
                strings('rewards.link_account_group.link_account_success', {
                  accountName: accountGroup?.metadata.name || 'Account',
                }),
              ),
            );
          }
          return { success: true, byAddress };
        }

        if (showToasts) {
          showToast(
            RewardsToastOptions.error(
              strings('rewards.link_account_group.link_account_error', {
                accountName: accountGroup?.metadata.name || 'Account',
              }),
            ),
          );
        }
        setIsError(true);
        return { success: false, byAddress };
      } catch (err) {
        Logger.log('useLinkAccountGroup: Failed to link account group', err);
        if (showToasts) {
          showToast(
            RewardsToastOptions.error(
              strings('rewards.link_account_group.link_account_error', {
                accountName: accountGroup?.metadata.name || 'Account',
              }),
            ),
          );
        }
        setIsError(true);
        return { success: false, byAddress };
      } finally {
        setIsLoading(false);
      }
    },
    [
      accountGroupsByWallet,
      getAccountsByGroupId,
      showToasts,
      triggerAccountLinkingEvent,
      showToast,
      RewardsToastOptions,
    ],
  );

  return {
    linkAccountGroup,
    isLoading,
    isError,
  };
};
