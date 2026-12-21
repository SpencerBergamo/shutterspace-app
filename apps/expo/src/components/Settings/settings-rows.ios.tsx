import Avatar from "@/src/components/Avatar";
import { iosIconMap } from "@/src/components/PlatformIcon/platform-icon.types";
import { Button, HStack, Image, Picker, RNHostView, Spacer, Text, VStack, ZStack } from "@expo/ui/swift-ui";
import {
    buttonStyle,
    contentShape,
    disabled,
    font,
    foregroundStyle,
    frame,
    lineLimit,
    listRowBackground,
    opacity,
    pickerStyle,
    shapes,
    tag,
} from "@expo/ui/swift-ui/modifiers";
import { View } from "react-native";
import type {
    SettingsPickerRowProps,
    SettingsProfileRowProps,
    SettingsRowProps,
} from "./settings-rows.types";

/**
 * A SwiftUI `Form` row: SF Symbol, title, and a chevron (or a "Soon" tag).
 * Built from primitives rather than the universal `ListItem`, whose iOS slots wrap
 * every accessory in an `RNHostView` and so can't take a native `Image`.
 */
export function SettingsRow({ title, icon, onPress, value, destructive, comingSoon, selected, colors }: SettingsRowProps) {
    const tint = destructive ? colors.danger : colors.primary;

    return (
        <Button
            onPress={onPress}
            modifiers={[
                buttonStyle("plain"),
                ...(comingSoon ? [disabled(), opacity(0.45)] : []),
                ...(selected ? [listRowBackground(selectedRowColor(colors.primary))] : []),
            ]}
        >
            <HStack spacing={14} modifiers={[contentShape(shapes.rectangle())]}>
                <Image
                    systemName={iosIconMap[icon]}
                    size={17}
                    color={tint}
                    modifiers={[frame({ width: 24 })]}
                />
                <Text
                    modifiers={[
                        lineLimit(1),
                        foregroundStyle(destructive ? colors.danger : { type: "hierarchical", style: "primary" }),
                    ]}
                >
                    {title}
                </Text>
                <Spacer />
                {value != null && !comingSoon ? (
                    <Text modifiers={[foregroundStyle({ type: "hierarchical", style: "secondary" })]}>
                        {value}
                    </Text>
                ) : null}
                {comingSoon ? (
                    <Text
                        modifiers={[
                            font({ size: 13, weight: "medium" }),
                            foregroundStyle({ type: "hierarchical", style: "secondary" }),
                        ]}
                    >
                        Soon
                    </Text>
                ) : (
                    <Image
                        systemName="chevron.right"
                        size={13}
                        modifiers={[
                            font({ weight: "semibold" }),
                            foregroundStyle({ type: "hierarchical", style: "tertiary" }),
                        ]}
                    />
                )}
            </HStack>
        </Button>
    );
}

const AVATAR_SIZE = 48;

/** The theme's primary at low opacity, like the system Settings sidebar's selection. */
function selectedRowColor(primary: string): string {
    return /^#[0-9a-f]{6}$/i.test(primary) ? `${primary}2E` : primary;
}

export function SettingsProfileRow({ nickname, email, avatarKey, onPress, selected, colors }: SettingsProfileRowProps) {
    return (
        <Button
            onPress={onPress}
            modifiers={[
                buttonStyle("plain"),
                ...(selected ? [listRowBackground(selectedRowColor(colors.primary))] : []),
            ]}
        >
            <HStack spacing={12} modifiers={[contentShape(shapes.rectangle())]}>
                {/* A fixed native frame: `matchContents` collapses inside a Form row. */}
                <ZStack modifiers={[frame({ width: AVATAR_SIZE, height: AVATAR_SIZE })]}>
                    <RNHostView>
                        {/* Avatar is a touchable; keep it from eating the row's tap. */}
                        <View pointerEvents="none" style={{ width: AVATAR_SIZE, height: AVATAR_SIZE }}>
                            <Avatar nickname={nickname ?? "No User"} avatarKey={avatarKey} size={AVATAR_SIZE} />
                        </View>
                    </RNHostView>
                </ZStack>
                <VStack alignment="leading" spacing={2}>
                    <Text modifiers={[font({ size: 17, weight: "semibold" }), lineLimit(1)]}>
                        {nickname ?? "Your profile"}
                    </Text>
                    <Text
                        modifiers={[
                            font({ size: 13 }),
                            lineLimit(1),
                            foregroundStyle({ type: "hierarchical", style: "secondary" }),
                        ]}
                    >
                        {email ?? "Add your details"}
                    </Text>
                </VStack>
                <Spacer />
                <Image
                    systemName="chevron.right"
                    size={13}
                    modifiers={[
                        font({ weight: "semibold" }),
                        foregroundStyle({ type: "hierarchical", style: "tertiary" }),
                    ]}
                />
            </HStack>
        </Button>
    );
}

/** SwiftUI menu-style `Picker`: the row shows the current value and opens a native menu. */
export function SettingsPickerRow<T extends string>({
    title,
    icon,
    value,
    options,
    onChange,
    colors,
}: SettingsPickerRowProps<T>) {
    return (
        <Picker
            selection={value}
            onSelectionChange={(selection) => onChange(selection as T)}
            modifiers={[pickerStyle("menu")]}
            label={
                <HStack spacing={14}>
                    <Image
                        systemName={iosIconMap[icon]}
                        size={17}
                        color={colors.primary}
                        modifiers={[frame({ width: 24 })]}
                    />
                    <Text modifiers={[lineLimit(1)]}>{title}</Text>
                </HStack>
            }
        >
            {options.map((option) => (
                <Text key={option.value} modifiers={[tag(option.value)]}>
                    {option.label}
                </Text>
            ))}
        </Picker>
    );
}
