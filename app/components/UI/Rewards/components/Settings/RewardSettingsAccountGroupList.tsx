import React, { useCallback, useMemo, useState, useEffect } from 'react';
import { useSelector } from 'react-redux';
import { FlatList, ListRenderItem } from 'react-native';
import { RootState } from '../../../../../reducers';
import { useTailwind } from '@metamask/design-system-twrnc-preset';
import {
  Box,
  Text,
  TextVariant,
  FontWeight,
  BoxFlexDirection,
  BoxAlignItems,
  BoxJustifyContent,
} from '@metamask/design-system-react-native';
import { strings } from '../../../../../../locales/i18n';
import Banner, {
  BannerVariant,
  BannerAlertSeverity,
} from '../../../../../component-library/components/Banners/Banner';
import { Skeleton } from '../../../../../component-library/components/Skeleton';
import TextFieldSearch from '../../../../../component-library/components/Form/TextFieldSearch/TextFieldSearch';
import {
  AccountGroupWithOptInStatus,
  useRewardOptinSummary,
  WalletWithAccountGroupsWithOptInStatus,
} from '../../hooks/useRewardOptinSummary';
import { selectAvatarAccountType } from '../../../../../selectors/settings';
import {
  selectIconSeedAddressByAccountGroupId,
  selectInternalAccountsByGroupId,
} from '../../../../../selectors/multichainAccounts/accounts';
import { ButtonVariants } from '../../../../../component-library/components/Buttons/Button';
import RewardSettingsAccountGroup from './RewardSettingsAccountGroup';
import { TextFieldSize } from '../../../../../component-library/components/Form/TextField';

interface FlatListItem {
  type: 'wallet' | 'accountGroup';
  walletItem?: WalletWithAccountGroupsWithOptInStatus;
  accountGroup?: AccountGroupWithOptInStatus;
  evmAddress?: string;
  allAddresses?: string[];
}

const RewardSettingsAccountGroupList: React.FC = () => {
  const tw = useTailwind();

  // Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState('');

  // Debounce search text with 300ms delay
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearchQuery(searchQuery);
    }, 300);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Move all expensive operations to parent component
  const avatarAccountType = useSelector(selectAvatarAccountType);

  const {
    byWallet,
    isLoading: isLoadingOptInSummary,
    hasError: hasErrorOptInSummary,
    refresh: fetchOptInStatus,
  } = useRewardOptinSummary();

  // Get all addresses for each account group
  const allAddresses = useSelector((state: RootState) => {
    const addresses: Record<string, string[]> = {};
    byWallet.forEach((walletItem) => {
      walletItem.groups.forEach((accountGroup) => {
        try {
          const accounts = selectInternalAccountsByGroupId(state)(
            accountGroup.id,
          );
          addresses[accountGroup.id] = accounts
            .map((account) => account.address)
            .filter(Boolean);
        } catch (error) {
          addresses[accountGroup.id] = [];
        }
      });
    });
    return addresses;
  });

  // Keep the original EVM address selector for backward compatibility
  const evmAddressSelectors = useMemo(() => {
    const selectors: Record<string, (state: RootState) => string | undefined> =
      {};
    byWallet.forEach((walletItem) => {
      walletItem.groups.forEach((accountGroup) => {
        if (!selectors[accountGroup.id]) {
          selectors[accountGroup.id] = (state: RootState) => {
            try {
              const selector = selectIconSeedAddressByAccountGroupId(
                accountGroup.id,
              );
              return selector(state);
            } catch (error) {
              return undefined;
            }
          };
        }
      });
    });
    return selectors;
  }, [byWallet]);

  // Use selectors to get all EVM addresses at once
  const evmAddresses = useSelector((state: RootState) => {
    const addresses: Record<string, string | undefined> = {};
    Object.entries(evmAddressSelectors).forEach(([id, selector]) => {
      addresses[id] = selector(state);
    });
    return addresses;
  });

  // Memoized function to get account status text
  const getAccountStatusText = useCallback(
    (accountGroup: AccountGroupWithOptInStatus) => {
      const totalAccounts =
        accountGroup.optedInAccounts.length +
        accountGroup.optedOutAccounts.length;
      const key =
        accountGroup.optedInAccounts.length === 1
          ? 'rewards.link_account_group.account_link_status.linked_singular'
          : 'rewards.link_account_group.account_link_status.linked_plural';
      return strings(key, {
        count: accountGroup.optedInAccounts.length,
        total: totalAccounts,
      });
    },
    [],
  );

  // FlatList render functions
  const renderWalletHeader = useCallback(
    (walletItem: WalletWithAccountGroupsWithOptInStatus) => (
      <Box
        twClassName="flex-row items-center justify-between px-3 py-2"
        flexDirection={BoxFlexDirection.Row}
        alignItems={BoxAlignItems.Center}
        justifyContent={BoxJustifyContent.Between}
      >
        <Text
          variant={TextVariant.BodyMd}
          fontWeight={FontWeight.Medium}
          twClassName="text-alternative"
        >
          {walletItem.wallet?.metadata?.name || 'Unknown Wallet'}
        </Text>
      </Box>
    ),
    [],
  );

  const renderAccountGroup = useCallback(
    (accountGroup: AccountGroupWithOptInStatus, evmAddress?: string) => (
      <RewardSettingsAccountGroup
        accountGroup={accountGroup}
        evmAddress={evmAddress}
        avatarAccountType={avatarAccountType}
        accountStatusText={getAccountStatusText(accountGroup)}
        totalAccounts={
          accountGroup.optedInAccounts.length +
          accountGroup.optedOutAccounts.length
        }
        isLinkable={accountGroup.optedOutAccounts.length > 0}
      />
    ),
    [avatarAccountType, getAccountStatusText],
  );

  const renderFlatListItem: ListRenderItem<FlatListItem> = useCallback(
    ({ item }) => {
      if (item.type === 'wallet' && item.walletItem) {
        return renderWalletHeader(item.walletItem);
      }

      if (item.type === 'accountGroup' && item.accountGroup) {
        return renderAccountGroup(item.accountGroup, item.evmAddress);
      }

      return null;
    },
    [renderWalletHeader, renderAccountGroup],
  );

  const keyExtractor = useCallback((item: FlatListItem, index: number) => {
    if (item.type === 'wallet' && item.walletItem) {
      return `wallet-${item.walletItem.wallet?.id || index}`;
    }

    if (item.type === 'accountGroup' && item.accountGroup) {
      return `accountGroup-${item.accountGroup.id}`;
    }

    return `item-${index}`;
  }, []);

  const ListEmptyComponent = useCallback(
    () => (
      <Box twClassName="py-8 px-4">
        <Text
          variant={TextVariant.BodyMd}
          twClassName="text-center text-alternative"
        >
          {strings('rewards.settings.no_results_found')}
        </Text>
      </Box>
    ),
    [],
  );

  // Filter wallets and account groups based on search query and flatten for FlatList
  const flatListData = useMemo(() => {
    if (!debouncedSearchQuery.trim()) {
      return byWallet;
    }

    const query = debouncedSearchQuery.toLowerCase().trim();

    return byWallet
      .map((walletItem) => {
        const walletName =
          walletItem.wallet?.metadata?.name?.toLowerCase() || '';
        const walletMatches = walletName.includes(query);

        const filteredGroups = walletItem.groups.filter((accountGroup) => {
          const accountGroupName = accountGroup.name?.toLowerCase() || '';

          // Check if account group name matches
          if (accountGroupName.includes(query)) {
            return true;
          }

          // Check if any account name matches
          const accountNamesMatch = [
            ...accountGroup.optedInAccounts,
            ...accountGroup.optedOutAccounts,
          ].some((account) => {
            const accountName = account.metadata?.name?.toLowerCase() || '';
            return accountName.includes(query);
          });

          if (accountNamesMatch) {
            return true;
          }

          // Check if any address matches (EVM, Solana, etc.)
          const addresses = allAddresses[accountGroup.id] || [];
          const addressesMatch = addresses.some((address) =>
            address.toLowerCase().includes(query),
          );

          if (addressesMatch) {
            return true;
          }

          // Include if wallet name matches (for backward compatibility)
          return walletMatches;
        });

        return {
          ...walletItem,
          groups: filteredGroups,
        };
      })
      .filter((walletItem) => walletItem.groups.length > 0);
  }, [byWallet, debouncedSearchQuery, allAddresses]);

  // Flatten data for FlatList
  const flattenedData = useMemo((): FlatListItem[] => {
    const items: FlatListItem[] = [];

    flatListData.forEach((walletItem) => {
      // Add wallet header
      items.push({
        type: 'wallet',
        walletItem,
      });

      // Add account groups
      walletItem.groups.forEach((accountGroup) => {
        items.push({
          type: 'accountGroup',
          accountGroup,
          evmAddress: evmAddresses[accountGroup.id],
          allAddresses: allAddresses[accountGroup.id],
        });
      });
    });

    return items;
  }, [flatListData, evmAddresses, allAddresses]);

  if (isLoadingOptInSummary) {
    return (
      <Box twClassName="gap-3">
        <TextFieldSearch
          placeholder={strings('rewards.settings.search_placeholder')}
          value=""
          style={tw.style('mx-4')}
        />
        {[...Array(3)].map((_, index) => (
          <Box
            key={index}
            twClassName="flex-row items-center gap-3 py-3 px-4 rounded-lg"
          >
            <Skeleton height={40} width={40} style={tw.style('rounded-full')} />
            <Skeleton height={20} width={120} />
          </Box>
        ))}
      </Box>
    );
  }

  if (hasErrorOptInSummary) {
    return (
      <Box twClassName="py-8">
        <Banner
          variant={BannerVariant.Alert}
          severity={BannerAlertSeverity.Error}
          title={strings('rewards.settings.error_title')}
          description={strings('rewards.settings.error_description')}
          actionButtonProps={{
            variant: ButtonVariants.Link,
            label: strings('rewards.settings.error_retry'),
            onPress: () => {
              fetchOptInStatus();
            },
          }}
        />
      </Box>
    );
  }

  // Account list using FlatList for better performance
  return (
    <Box twClassName="flex-1">
      <Box twClassName="pb-4 px-2 pt-4">
        <TextFieldSearch
          placeholder={strings('rewards.settings.search_placeholder')}
          value={searchQuery}
          onChangeText={setSearchQuery}
          showClearButton={!!searchQuery}
          onPressClearButton={() => setSearchQuery('')}
          size={TextFieldSize.Lg}
          style={tw.style('bg-background-muted bg-background-default"')}
        />
      </Box>
      <FlatList
        data={flattenedData}
        renderItem={renderFlatListItem}
        keyExtractor={keyExtractor}
        ListEmptyComponent={ListEmptyComponent}
        contentContainerStyle={tw.style('flex-grow')}
        showsVerticalScrollIndicator={false}
      />
    </Box>
  );
};

export default RewardSettingsAccountGroupList;
