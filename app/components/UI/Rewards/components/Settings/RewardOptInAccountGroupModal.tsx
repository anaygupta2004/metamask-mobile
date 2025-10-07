import React, { useCallback, useRef, useMemo } from 'react';
import { FlatList, ActivityIndicator } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useTailwind } from '@metamask/design-system-twrnc-preset';
import {
  Box,
  Text,
  TextVariant,
  BoxFlexDirection,
  BoxAlignItems,
  BoxJustifyContent,
} from '@metamask/design-system-react-native';
import Icon, {
  IconColor,
  IconName,
} from '../../../../../component-library/components/Icons/Icon';
import BottomSheet, {
  BottomSheetRef,
} from '../../../../../component-library/components/BottomSheets/BottomSheet';
import BottomSheetHeader from '../../../../../component-library/components/BottomSheets/BottomSheetHeader';
import { strings } from '../../../../../../locales/i18n';
import { AccountGroupId } from '@metamask/account-api';
import { renderSlightlyLongAddress } from '../../../../../util/address';
import NetworkAvatars from './NetworkAvatars';
import { useRewardOptinSummary } from '../../hooks/useRewardOptinSummary';
import { selectAccountGroupById } from '../../../../../selectors/multichainAccounts/accountTreeController';
import { useSelector } from 'react-redux';
import { RootState } from '../../../../../reducers';

interface RouteParams {
  accountGroupId: AccountGroupId;
}

interface AddressItem {
  address: string;
  hasOptedIn: boolean;
  scopes: string[];
}

const RewardOptInAccountGroupModal: React.FC = () => {
  const navigation = useNavigation();
  const route = useRoute();
  const { accountGroupId } = route.params as RouteParams;
  const tw = useTailwind();
  const accountGroupContext = useSelector((state: RootState) =>
    selectAccountGroupById(state, accountGroupId),
  );
  const sheetRef = useRef<BottomSheetRef>(null);
  const { byWallet } = useRewardOptinSummary();

  const accountGroup = useMemo(
    () =>
      byWallet
        .find((wallet) =>
          wallet.groups.some((group) => group.id === accountGroupId),
        )
        ?.groups.find((group) => group.id === accountGroupId),
    [byWallet, accountGroupId],
  );

  const handleDismiss = useCallback(() => {
    navigation.goBack();
  }, [navigation]);

  // Prepare address data grouped by linked/unlinked status
  const addressData = useMemo(() => {
    if (!accountGroup) return [];
    const linkedAddresses: AddressItem[] = accountGroup.optedInAccounts.map(
      (account) => ({
        address: account.address,
        hasOptedIn: true,
        scopes: account.scopes || [],
      }),
    );

    const unlinkedAddresses: AddressItem[] = accountGroup.optedOutAccounts.map(
      (account) => ({
        address: account.address,
        hasOptedIn: false,
        scopes: account.scopes || [],
      }),
    );

    return [...linkedAddresses, ...unlinkedAddresses];
  }, [accountGroup]);

  const renderAddressItem = useCallback(
    ({ item }: { item: AddressItem }) => {
      const isCurrentlyLinking = false; // TODO: Implement when progress is fully defined

      return (
        <Box
          twClassName="flex-row items-center justify-between px-4 py-3 rounded-lg border border-muted mb-2"
          flexDirection={BoxFlexDirection.Row}
          alignItems={BoxAlignItems.Center}
          justifyContent={BoxJustifyContent.Between}
        >
          <Box
            flexDirection={BoxFlexDirection.Row}
            alignItems={BoxAlignItems.Center}
            twClassName="flex-1"
          >
            {isCurrentlyLinking ? (
              <ActivityIndicator size="small" />
            ) : (
              <Icon
                name={item.hasOptedIn ? IconName.Check : IconName.Close}
                color={item.hasOptedIn ? IconColor.Success : IconColor.Error}
              />
            )}

            <Box
              flexDirection={BoxFlexDirection.Row}
              alignItems={BoxAlignItems.Center}
              twClassName="flex-1 ml-3 gap-2"
            >
              <Text variant={TextVariant.BodySm} twClassName="text-alternative">
                {renderSlightlyLongAddress(item.address)}
              </Text>

              <NetworkAvatars
                scopes={item.scopes}
                maxVisible={3}
                testID={`network-avatars-${item.address}`}
              />
            </Box>
          </Box>
        </Box>
      );
    },
    [], // TODO: Add progress dependency when progress is fully defined
  );

  return (
    <BottomSheet
      ref={sheetRef}
      shouldNavigateBack={false}
      onClose={handleDismiss}
    >
      {Boolean(accountGroupContext?.metadata?.name) && (
        <BottomSheetHeader onClose={handleDismiss}>
          {strings('rewards.link_account_group.link_account_with_name', {
            accountName: accountGroupContext?.metadata?.name,
          })}
        </BottomSheetHeader>
      )}

      <Box twClassName="p-4 gap-2">
        {addressData.length > 0 && (
          <FlatList
            data={addressData}
            keyExtractor={(item) => `${item.address}`}
            renderItem={renderAddressItem}
            showsVerticalScrollIndicator
            style={tw.style('max-h-80')}
          />
        )}
      </Box>
    </BottomSheet>
  );
};

export default RewardOptInAccountGroupModal;
