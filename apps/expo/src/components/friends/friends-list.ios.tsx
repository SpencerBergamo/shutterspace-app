import Avatar from "@/src/components/Avatar";
import { iosIconMap } from "@/src/components/PlatformIcon/platform-icon.types";
import type { AppThemeColors } from "@/src/constants/styles";
import { useAppTheme } from "@/src/context/AppThemeContext";
import { Host } from "@expo/ui";
import { Button, HStack, List, RNHostView, Section, Spacer, SwipeActions, Text, VStack, ZStack } from "@expo/ui/swift-ui";
import {
    buttonBorderShape,
    buttonStyle,
    font,
    foregroundStyle,
    frame,
    labelStyle,
    lineLimit,
    listRowBackground,
    listStyle,
    scrollContentBackground,
    tint,
} from "@expo/ui/swift-ui/modifiers";
import type { FriendEntry } from "@shutterspace/backend/types/Friend";
import type { ReactElement } from "react";
import { View } from "react-native";
import type { FriendsListProps } from "./friends-list.types";

const AVATAR_SIZE = 40;

/** A SwiftUI `List`: friends swipe left to reveal Remove (VoiceOver offers it as a row action). */
export function FriendsList({ overview, onRemove, onAccept, onDecline, onCancelRequest }: FriendsListProps) {
    const { colors, colorScheme } = useAppTheme();
    const { friends, incoming, outgoing } = overview;
    const rowBackground = [listRowBackground(colors.surface)];

    return (
        <Host style={{ flex: 1, backgroundColor: colors.background }} colorScheme={colorScheme} seedColor={colors.primary}>
            <List modifiers={[listStyle("insetGrouped"), scrollContentBackground("hidden")]}>
                {incoming.length > 0 ? (
                    <Section title={`Requests · ${incoming.length}`}>
                        {incoming.map((entry) => (
                            <PersonRow
                                key={entry.friendshipId}
                                entry={entry}
                                subtitle="Wants to be friends"
                                colors={colors}
                                modifiers={rowBackground}
                            >
                                {/* An explicit style per button: with the default one, tapping the row presses both. */}
                                <HStack spacing={8}>
                                    <Button
                                        label={`Decline ${entry.nickname}`}
                                        systemImage={iosIconMap.close}
                                        onPress={() => onDecline(entry)}
                                        modifiers={[
                                            labelStyle("iconOnly"),
                                            buttonStyle("bordered"),
                                            buttonBorderShape("circle"),
                                            tint(colors.caption),
                                        ]}
                                    />
                                    <Button
                                        label={`Accept ${entry.nickname}`}
                                        systemImage={iosIconMap.checkmark}
                                        onPress={() => onAccept(entry)}
                                        modifiers={[
                                            labelStyle("iconOnly"),
                                            buttonStyle("borderedProminent"),
                                            buttonBorderShape("circle"),
                                            tint(colors.primary),
                                        ]}
                                    />
                                </HStack>
                            </PersonRow>
                        ))}
                    </Section>
                ) : null}

                {friends.length > 0 ? (
                    <Section title={`${friends.length} ${friends.length === 1 ? "Friend" : "Friends"}`}>
                        {friends.map((entry) => (
                            <SwipeActions key={entry.friendshipId} modifiers={rowBackground}>
                                <PersonRow entry={entry} colors={colors} />
                                <SwipeActions.Actions edge="trailing" allowsFullSwipe={false}>
                                    {/* Red by tint, not `role="destructive"`: that role takes the row out of the
                                        list right away, before the removal has been confirmed. */}
                                    <Button
                                        label="Remove Friend"
                                        systemImage={iosIconMap.delete}
                                        onPress={() => onRemove(entry)}
                                        modifiers={[labelStyle("iconOnly"), tint(colors.danger)]}
                                    />
                                </SwipeActions.Actions>
                            </SwipeActions>
                        ))}
                    </Section>
                ) : null}

                {outgoing.length > 0 ? (
                    <Section title="Sent" footer={<Text>{"They'll show up as friends once they accept."}</Text>}>
                        {outgoing.map((entry) => (
                            <PersonRow
                                key={entry.friendshipId}
                                entry={entry}
                                subtitle="Request sent"
                                colors={colors}
                                modifiers={rowBackground}
                            >
                                <Button
                                    label="Cancel"
                                    onPress={() => onCancelRequest(entry)}
                                    modifiers={[buttonStyle("borderless"), tint(colors.primary)]}
                                />
                            </PersonRow>
                        ))}
                    </Section>
                ) : null}
            </List>
        </Host>
    );
}

function PersonRow({
    entry,
    subtitle,
    colors,
    modifiers,
    children,
}: {
    entry: FriendEntry;
    subtitle?: string;
    colors: AppThemeColors;
    modifiers?: ReturnType<typeof listRowBackground>[];
    children?: ReactElement;
}) {
    return (
        <HStack spacing={12} modifiers={modifiers}>
            {/* A fixed native frame: `matchContents` collapses inside a List row. */}
            <ZStack modifiers={[frame({ width: AVATAR_SIZE, height: AVATAR_SIZE })]}>
                <RNHostView>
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
            </ZStack>
            <VStack alignment="leading" spacing={1}>
                <Text modifiers={[font({ size: 16, weight: "semibold" }), lineLimit(1), foregroundStyle(colors.text)]}>
                    {entry.nickname}
                </Text>
                {subtitle ? (
                    <Text modifiers={[font({ size: 13 }), lineLimit(1), foregroundStyle(colors.caption)]}>{subtitle}</Text>
                ) : null}
            </VStack>
            <Spacer />
            {children}
        </HStack>
    );
}
