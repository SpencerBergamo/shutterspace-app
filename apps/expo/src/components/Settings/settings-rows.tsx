import Avatar from "@/src/components/Avatar";
import { toolbarIcon } from "@/src/components/PlatformIcon/toolbar-icon";
import { Column, Icon, RNHostView, Row, Spacer, Text } from "@expo/ui";
import { DropdownMenu, DropdownMenuItem, Text as ComposeText } from "@expo/ui/jetpack-compose";
import { fillMaxWidth } from "@expo/ui/jetpack-compose/modifiers";
import { useState } from "react";
import { View } from "react-native";
import type {
    SettingsPickerRowProps,
    SettingsProfileRowProps,
    SettingsRowProps,
} from "./settings-rows.types";

const AVATAR_SIZE = 48;

/**
 * Android row content for a `FieldGroup.Section`. The section already wraps each
 * child in a Material 3 `ListItem`, so this is just the row's contents, not another
 * `ListItem`. Icons are the Lucide set converted to vector drawables by `toolbarIcon`.
 */
export function SettingsRow({ title, icon, onPress, value, destructive, comingSoon, selected, colors }: SettingsRowProps) {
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
                textStyle={{
                    fontSize: 16,
                    fontWeight: selected ? "600" : undefined,
                    color: destructive ? colors.danger : selected ? colors.primary : colors.text,
                }}
            >
                {title}
            </Text>
            <Spacer flexible />
            {comingSoon ? (
                <Text textStyle={{ fontSize: 13, fontWeight: "500", color: colors.caption }}>Soon</Text>
            ) : value != null ? (
                <Text textStyle={{ fontSize: 14, color: colors.caption }}>{value}</Text>
            ) : null}
        </Row>
    );
}

export function SettingsProfileRow({ nickname, email, avatarKey, onPress, selected, colors }: SettingsProfileRowProps) {
    return (
        <Row alignment="center" spacing={14} onPress={onPress} modifiers={[fillMaxWidth()]}>
            <RNHostView matchContents>
                {/* Avatar is a touchable; keep it from eating the row's tap. Sized explicitly, or it
                    stretches to the host's full width and pushes the name out of the row. */}
                <View pointerEvents="none" style={{ width: AVATAR_SIZE, height: AVATAR_SIZE }}>
                    <Avatar nickname={nickname ?? "No User"} avatarKey={avatarKey} size={AVATAR_SIZE} />
                </View>
            </RNHostView>
            <Column spacing={2}>
                <Text numberOfLines={1} textStyle={{ fontSize: 17, fontWeight: "600", color: selected ? colors.primary : colors.text }}>
                    {nickname ?? "Your profile"}
                </Text>
                <Text numberOfLines={1} textStyle={{ fontSize: 13, color: colors.caption }}>
                    {email ?? "Add your details"}
                </Text>
            </Column>
        </Row>
    );
}

/** Shows the current value; tapping opens a Material 3 dropdown menu anchored to the row. */
export function SettingsPickerRow<T extends string>({
    title,
    icon,
    value,
    options,
    onChange,
    colors,
}: SettingsPickerRowProps<T>) {
    const [expanded, setExpanded] = useState(false);
    const selectedLabel = options.find((option) => option.value === value)?.label ?? "";

    return (
        <DropdownMenu
            expanded={expanded}
            onDismissRequest={() => setExpanded(false)}
            modifiers={[fillMaxWidth()]}
        >
            <DropdownMenu.Trigger>
                <Row alignment="center" spacing={16} onPress={() => setExpanded(true)} modifiers={[fillMaxWidth()]}>
                    <Icon name={toolbarIcon(icon)} size={22} color={colors.primary} />
                    <Text numberOfLines={1} textStyle={{ fontSize: 16, color: colors.text }}>
                        {title}
                    </Text>
                    <Spacer flexible />
                    <Text textStyle={{ fontSize: 14, color: colors.caption }}>{selectedLabel}</Text>
                </Row>
            </DropdownMenu.Trigger>
            <DropdownMenu.Items>
                {options.map((option) => (
                    <DropdownMenuItem
                        key={option.value}
                        onClick={() => {
                            onChange(option.value);
                            setExpanded(false);
                        }}
                    >
                        <DropdownMenuItem.Text>
                            <ComposeText>{option.label}</ComposeText>
                        </DropdownMenuItem.Text>
                        {option.value === value ? (
                            <DropdownMenuItem.TrailingIcon>
                                <Icon name={toolbarIcon("checkmark")} size={20} color={colors.primary} />
                            </DropdownMenuItem.TrailingIcon>
                        ) : null}
                    </DropdownMenuItem>
                ))}
            </DropdownMenu.Items>
        </DropdownMenu>
    );
}
