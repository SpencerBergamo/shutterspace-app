import PlatformIcon from "@/src/components/PlatformIcon/platform-icon";
import { useAppTheme } from "@/src/context/AppThemeContext";
import { BottomSheet } from "@expo/ui/community/bottom-sheet";
import { useMemo, useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, TextInput, View, useWindowDimensions } from "react-native";
import { emojiCatalog, searchEmoji, type EmojiEntry } from "./emoji-catalog";

const SNAP_POINTS = ["60%", "100%"];
/** Smallest cell; cells grow to share any leftover width so the grid is centered. */
const MIN_CELL = 44;
const SIDE_PADDING = 12;

type Row =
    | { kind: "header"; key: string; title: string }
    | { kind: "emojis"; key: string; emojis: EmojiEntry[] };

function chunk(emojis: EmojiEntry[], size: number, keyPrefix: string): Row[] {
    const rows: Row[] = [];
    for (let i = 0; i < emojis.length; i += size) {
        rows.push({ kind: "emojis", key: `${keyPrefix}-${i}`, emojis: emojis.slice(i, i + size) });
    }
    return rows;
}

interface EmojiSheetProps {
    open: boolean;
    /** Your current reaction, highlighted. */
    selected: string | null;
    onPick: (emoji: string) => void;
    onClose: () => void;
}

/** Every emoji, by category, with search; in Expo UI's native sheet. */
export function EmojiSheet({ open, selected, onPick, onClose }: EmojiSheetProps) {
    const { colors } = useAppTheme();

    return (
        <BottomSheet
            index={open ? 0 : -1}
            snapPoints={SNAP_POINTS}
            enablePanDownToClose
            backgroundStyle={{ backgroundColor: colors.background }}
            onClose={onClose}
        >
            {open ? <EmojiGrid selected={selected} onPick={onPick} /> : null}
        </BottomSheet>
    );
}

function EmojiGrid({ selected, onPick }: { selected: string | null; onPick: (emoji: string) => void }) {
    const { colors } = useAppTheme();
    const window = useWindowDimensions();
    // The sheet can be narrower than the screen (iPad, floating sheets); measured below.
    const [width, setWidth] = useState(window.width);
    const [query, setQuery] = useState("");
    const columns = Math.max(5, Math.floor((width - SIDE_PADDING * 2) / MIN_CELL));
    const cellWidth = (width - SIDE_PADDING * 2) / columns;

    const rows = useMemo<Row[]>(() => {
        if (query.trim()) return chunk(searchEmoji(query), columns, "search");
        return emojiCatalog().flatMap((group) => [
            { kind: "header" as const, key: `h-${group.title}`, title: group.title },
            ...chunk(group.emojis, columns, group.title),
        ]);
    }, [query, columns]);

    return (
        <View style={styles.root} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
            <View style={[styles.search, { backgroundColor: colors.grey3, borderColor: colors.border }]}>
                <PlatformIcon name="search" size={16} color={colors.caption} />
                <TextInput
                    testID="emoji-search"
                    value={query}
                    onChangeText={setQuery}
                    placeholder="Search emoji"
                    placeholderTextColor={colors.caption}
                    style={[styles.searchInput, { color: colors.text }]}
                    autoCorrect={false}
                    autoCapitalize="none"
                    clearButtonMode="while-editing"
                    returnKeyType="search"
                />
            </View>
            <FlatList
                testID="emoji-grid"
                data={rows}
                keyExtractor={(row) => row.key}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="on-drag"
                initialNumToRender={14}
                contentContainerStyle={styles.listContent}
                renderItem={({ item }) =>
                    item.kind === "header" ? (
                        <Text style={[styles.header, { color: colors.caption }]} accessibilityRole="header">
                            {item.title}
                        </Text>
                    ) : (
                        <View style={styles.row}>
                            {item.emojis.map((entry) => (
                                <Pressable
                                    key={entry.emoji}
                                    accessibilityRole="button"
                                    accessibilityLabel={entry.name}
                                    accessibilityState={{ selected: entry.emoji === selected }}
                                    onPress={() => onPick(entry.emoji)}
                                    style={({ pressed }) => [
                                        styles.cell,
                                        { width: cellWidth },
                                        entry.emoji === selected && { backgroundColor: colors.grey3 },
                                        pressed && { opacity: 0.5 },
                                    ]}
                                >
                                    <Text style={styles.emoji}>{entry.emoji}</Text>
                                </Pressable>
                            ))}
                        </View>
                    )
                }
                ListEmptyComponent={<Text style={[styles.empty, { color: colors.caption }]}>No emoji found</Text>}
            />
        </View>
    );
}

const styles = StyleSheet.create({
    root: { flex: 1, paddingTop: 16 },
    search: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        marginHorizontal: SIDE_PADDING,
        marginBottom: 8,
        paddingHorizontal: 12,
        borderRadius: 10,
        borderWidth: StyleSheet.hairlineWidth,
    },
    searchInput: { flex: 1, fontSize: 16, paddingVertical: 10 },
    listContent: { paddingHorizontal: SIDE_PADDING, paddingBottom: 16 },
    header: { fontSize: 13, fontWeight: "600", paddingTop: 12, paddingBottom: 4 },
    row: { flexDirection: "row" },
    cell: { height: MIN_CELL, alignItems: "center", justifyContent: "center", borderRadius: 10 },
    emoji: { fontSize: 30 },
    empty: { textAlign: "center", paddingTop: 32, fontSize: 15 },
});
