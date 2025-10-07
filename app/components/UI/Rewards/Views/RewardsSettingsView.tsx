import React, { useEffect, useRef } from 'react';
import { useNavigation } from '@react-navigation/native';
import { useTailwind } from '@metamask/design-system-twrnc-preset';
import { getNavigationOptionsTitle } from '../../Navbar';
import { strings } from '../../../../../locales/i18n';
import ErrorBoundary from '../../../Views/ErrorBoundary';
import { useTheme } from '../../../../util/theme';
import { Box, Text, TextVariant } from '@metamask/design-system-react-native';
import Button, {
  ButtonVariants,
} from '../../../../component-library/components/Buttons/Button';
import Routes from '../../../../constants/navigation/Routes';
import RewardSettingsAccountGroupList from '../components/Settings/RewardSettingsAccountGroupList';
import { useOptout } from '../hooks/useOptout';
import { useSeasonStatus } from '../hooks/useSeasonStatus';
import { useMetrics, MetaMetricsEvents } from '../../../hooks/useMetrics';
import { FlatList, ListRenderItem } from 'react-native';
import { RewardsMetricsButtons } from '../utils';

interface SettingsSection {
  id: string;
  type: 'header' | 'account-list' | 'opt-out';
}

const RewardsSettingsView: React.FC = () => {
  const tw = useTailwind();
  const navigation = useNavigation();
  const { colors } = useTheme();
  const { isLoading: isOptingOut, showOptoutBottomSheet } = useOptout();
  const { trackEvent, createEventBuilder } = useMetrics();
  const hasTrackedSettingsViewed = useRef(false);

  // Create sections data for FlatList
  const sectionsData: SettingsSection[] = [
    { id: 'header', type: 'header' },
    { id: 'account-list', type: 'account-list' },
    { id: 'opt-out', type: 'opt-out' },
  ];

  useSeasonStatus(); // this view doesnt have seasonstatus component so we need this if this data shouldn't be available.

  // Set navigation title with back button
  useEffect(() => {
    navigation.setOptions({
      ...getNavigationOptionsTitle(
        strings('rewards.settings.title'),
        navigation,
        false,
        colors,
      ),
      headerTitleAlign: 'center',
    });
  }, [colors, navigation]);

  useEffect(() => {
    if (!hasTrackedSettingsViewed.current) {
      trackEvent(
        createEventBuilder(MetaMetricsEvents.REWARDS_SETTINGS_VIEWED).build(),
      );
      hasTrackedSettingsViewed.current = true;
    }
  }, [trackEvent, createEventBuilder]);

  const renderSection: ListRenderItem<SettingsSection> = ({ item }) => {
    switch (item.type) {
      case 'header':
        return (
          <Box twClassName="gap-4 px-4 pt-4">
            <Box twClassName="gap-2">
              <Text variant={TextVariant.HeadingMd}>
                {strings('rewards.settings.subtitle')}
              </Text>

              <Text variant={TextVariant.BodyMd} twClassName="text-alternative">
                {strings('rewards.settings.description')}
              </Text>
            </Box>
          </Box>
        );

      case 'account-list':
        return (
          <Box twClassName="px-4">
            <RewardSettingsAccountGroupList />
          </Box>
        );

      case 'opt-out':
        return (
          <Box twClassName="gap-4 flex-col px-4 pb-4">
            <Box twClassName="gap-2">
              <Text variant={TextVariant.HeadingSm}>
                {strings('rewards.optout.title')}
              </Text>
              <Text variant={TextVariant.BodySm} twClassName="text-alternative">
                {strings('rewards.optout.description')}
              </Text>
            </Box>

            <Button
              variant={ButtonVariants.Secondary}
              label={strings('rewards.optout.confirm')}
              isDisabled={isOptingOut}
              isDanger
              width={null as unknown as number}
              onPress={() => {
                showOptoutBottomSheet(Routes.REWARDS_SETTINGS_VIEW);
                trackEvent(
                  createEventBuilder(
                    MetaMetricsEvents.REWARDS_PAGE_BUTTON_CLICKED,
                  )
                    .addProperties({
                      button_type: RewardsMetricsButtons.OPT_OUT,
                    })
                    .build(),
                );
              }}
            />
          </Box>
        );

      default:
        return null;
    }
  };

  return (
    <ErrorBoundary navigation={navigation} view="RewardsSettingsView">
      <FlatList
        data={sectionsData}
        renderItem={renderSection}
        keyExtractor={(item) => item.id}
        style={tw.style('flex-1')}
        contentContainerStyle={tw.style('gap-6')}
        showsVerticalScrollIndicator={false}
        removeClippedSubviews={false}
      />
    </ErrorBoundary>
  );
};

export default RewardsSettingsView;
