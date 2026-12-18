import Avatar from "@/src/components/Avatar";
import { toolbarIcon } from "@/src/components/PlatformIcon/toolbar-icon";
import { Column, Icon, RNHostView, Row, Spacer, Text } from "@expo/ui";
import { fillMaxWidth } from "@expo/ui/jetpack-compose/modifiers";
import { View } from "react-native";
import type { SettingsProfileRowProps, SettingsRowProps } from "./settings-rows.types";

/**
 * Android row content for a `FieldGroup.Section`. The section already wraps each
 * child in a Material 3 `ListItem`, so this is just the row's contents, not another
 * `ListItem`. Icons are the Lucide set converted to vector drawables by `toolbarIcon`.
 */
export function SettingsRow({ title, icon, onPress, destructive, comingSoon, colors }: SettingsRowProps) {
    const tint = destructive ? colors.danger : colors.primary;

    return (
        <Row
            alignment="center"
            spacing={16}
            onPress={onPress}
            disabled={comingSoon || !onPress}
            style={comingSoon ? { opacity: 0.45 } : undefined}
            modifiers={[fillMaxWidth()]}
        >
            <Icon name={toolbarIcon(icon)} size={22} color={tint} />
            <Text
                numberOfLines={1}
                textStyle={{ fontSize: 16, color: destructive ? colors.danger : colors.text }}
            >
                {title}
            </Text>
            <Spacer flexible />
            {comingSoon ? (
                <Text textStyle={{ fontSize: 13, fontWeight: "500", color: colors.caption }}>Soon</Text>
            ) : null}
        </Row>
    );
}

export function SettingsProfileRow({ nickname, email, avatarKey, onPress, colors }: SettingsProfileRowProps) {
    return (
        <Row alignment="center" spacing={14} onPress={onPress} modifiers={[fillMaxWidth()]}>
            <RNHostView matchContents>
                {/* Avatar is a touchable; keep it from eating the row's tap. */}
                <View pointerEvents="none">
                    <Avatar nickname={nickname ?? "No User"} avatarKey={avatarKey} size={48} />
                </View>
            </RNHostView>
            <Column spacing={2}>
                <Text numberOfLines={1} textStyle={{ fontSize: 17, fontWeight: "600", color: colors.text }}>
                    {nickname ?? "Your profile"}
                </Text>
                <Text numberOfLines={1} textStyle={{ fontSize: 13, color: colors.caption }}>
                    {email ?? "Add your details"}
                </Text>
            </Column>
        </Row>
    );
}
