import Avatar from "@/src/components/Avatar";
import { toolbarIcon } from "@/src/components/PlatformIcon/toolbar-icon";
import { fieldGroupStyle } from "@/src/components/Settings/field-group-style";
import { ToolbarColorsProvider, ToolbarMenu, ToolbarMenuItem } from "@/src/components/toolbars/android/toolbar-items";
import type { AppThemeColors } from "@/src/constants/styles";
import { useAppTheme } from "@/src/context/AppThemeContext";
import { FieldGroup, Host, RNHostView, Text as UniversalText } from "@expo/ui";
import { Column, FilledIconButton, Icon, IconButton, Row, Text, TextButton } from "@expo/ui/jetpack-compose";
import { fillMaxWidth, weight } from "@expo/ui/jetpack-compose/modifiers";
import type { FriendEntry } from "@shutterspace/backend/types/Friend";
import type { ReactNode } from "react";
import { View, type ImageSourcePropType } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { FriendsListProps } from "./friends-list.types";

const AVATAR_SIZE = 40;

/**
 * Android: Material 3 grouped list items, as in Settings. `@expo/ui` has no swipe
 * actions for Compose, so each friend has a ••• menu with Remove instead.
 */
export function FriendsList({ overview, onRemove, onAccept, onDecline, onCancelRequest }: FriendsListProps) {
    const { colors, colorScheme } = useAppTheme();
    const { bottom } = useSafeAreaInsets();
    const { friends, incoming, outgoing } = overview;

    return (
        <Host style={{ flex: 1 }} colorScheme={colorScheme} seedColor={colors.primary}>
            <FieldGroup style={fieldGroupStyle(colors)}>
                {incoming.length > 0 ? (
                    <FieldGroup.Section title={`Requests · ${incoming.length}`}>
                        {incoming.map((entry) => (
                            <PersonRow
                                key={entry.friendshipId}
                                entry={entry}
                                subtitle="Wants to be friends"
                                colors={colors}
                            >
                                <IconButton onClick={() => onDecline(entry)}>
                                    <Icon
                                        source={toolbarIcon("close") as ImageSourcePropType}
                                        tint={colors.text}
                                        size={20}
                                        contentDescription={`Decline ${entry.nickname}`}
                                    />
                                </IconButton>
                                <FilledIconButton
                                    onClick={() => onAccept(entry)}
                                    colors={{ containerColor: colors.primary, contentColor: "#FFFFFF" }}
                                >
                                    <Icon
                                        source={toolbarIcon("checkmark") as ImageSourcePropType}
                                        tint="#FFFFFF"
                                        size={20}
                                        contentDescription={`Accept ${entry.nickname}`}
                                    />
                                </FilledIconButton>
                            </PersonRow>
                        ))}
                    </FieldGroup.Section>
                ) : null}

                {friends.length > 0 ? (
                    <FieldGroup.Section title={`${friends.length} ${friends.length === 1 ? "Friend" : "Friends"}`}>
                        {friends.map((entry) => (
                            <PersonRow key={entry.friendshipId} entry={entry} colors={colors}>
                                {/* The menu's item is destructive, so its text and icon take the danger color. */}
                                <ToolbarColorsProvider tint={colors.danger} background={colors.surface}>
                                    <ToolbarMenu
                                        icon="more"
                                        label={`Options for ${entry.nickname}`}
                                        tintColor={colors.caption}
                                    >
                                        <ToolbarMenuItem icon="personRemove" onPress={() => onRemove(entry)}>
                                            Remove Friend
                                        </ToolbarMenuItem>
                                    </ToolbarMenu>
                                </ToolbarColorsProvider>
                            </PersonRow>
                        ))}
                    </FieldGroup.Section>
                ) : null}

                {outgoing.length > 0 ? (
                    <FieldGroup.Section title="Sent">
                        {outgoing.map((entry) => (
                            <PersonRow key={entry.friendshipId} entry={entry} subtitle="Request sent" colors={colors}>
                                <TextButton onClick={() => onCancelRequest(entry)}>
                                    <Text color={colors.primary}>Cancel</Text>
                                </TextButton>
                            </PersonRow>
                        ))}
                        <FieldGroup.SectionFooter>
                            <UniversalText textStyle={{ fontSize: 13, color: colors.caption }}>
                                {"They'll show up as friends once they accept."}
                            </UniversalText>
                        </FieldGroup.SectionFooter>
                    </FieldGroup.Section>
                ) : null}

                {/* Lets the last row scroll clear of the navigation bar, as in Settings. */}
                <FieldGroup.Section style={{ height: bottom + 16 }}>{null}</FieldGroup.Section>
            </FieldGroup>
        </Host>
    );
}

function PersonRow({
    entry,
    subtitle,
    colors,
    children,
}: {
    entry: FriendEntry;
    subtitle?: string;
    colors: AppThemeColors;
    children?: ReactNode;
}) {
    return (
        <Row verticalAlignment="center" horizontalArrangement={{ spacedBy: 12 }} modifiers={[fillMaxWidth()]}>
            <RNHostView matchContents>
                {/* Avatar is itself touchable; keep it from eating the row's touches. */}
                <View pointerEvents="none" style={{ width: AVATAR_SIZE, height: AVATAR_SIZE }}>
                    <Avatar
                        nickname={entry.nickname}
                        avatarKey={entry.avatarKey}
                        ssoAvatarUrl={entry.ssoAvatarUrl}
                        size={AVATAR_SIZE}
                    />
                </View>
            </RNHostView>
            {/* Takes the leftover width, so a long name truncates instead of pushing the buttons out. */}
            <Column modifiers={[weight(1)]}>
                <Text maxLines={1} overflow="ellipsis" color={colors.text} style={{ fontSize: 16, fontWeight: "600" }}>
                    {entry.nickname}
                </Text>
                {subtitle ? (
                    <Text maxLines={1} overflow="ellipsis" color={colors.caption} style={{ fontSize: 13 }}>
                        {subtitle}
                    </Text>
                ) : null}
            </Column>
            {children}
        </Row>
    );
}
