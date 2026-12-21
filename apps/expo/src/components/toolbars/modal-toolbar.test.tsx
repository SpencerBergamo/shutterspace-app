/* eslint-disable @typescript-eslint/no-require-imports */
// Jest resolves the iOS build (`modal-toolbar.ios.tsx`).
import { fireEvent, render, screen } from "@testing-library/react-native";
import { ModalToolbar } from "./modal-toolbar";

jest.mock("@/src/components/PlatformIcon/toolbar-icon", () => ({ toolbarIcon: (name: string) => name }));

type MockButtonProps = {
    accessibilityLabel?: string;
    disabled?: boolean;
    icon?: string;
    onPress: () => void;
    children?: React.ReactNode;
};

// Stack.Toolbar items are native; render them as plain views so their wiring can be pressed.
jest.mock("expo-router", () => {
    const { Pressable, Text, View } = require("react-native");
    const Toolbar = Object.assign(
        ({ placement, children }: { placement: string; children?: React.ReactNode }) => (
            <View testID={`toolbar-${placement}`}>{children}</View>
        ),
        {
            Button: ({ accessibilityLabel, disabled, icon, onPress, children }: MockButtonProps) => (
                <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={accessibilityLabel}
                    accessibilityHint={icon}
                    accessibilityState={{ disabled: !!disabled }}
                    disabled={disabled}
                    onPress={onPress}
                >
                    {children}
                </Pressable>
            ),
            Label: ({ children }: { children: string }) => <Text>{children}</Text>,
        },
    );
    return { Stack: { Toolbar } };
});

describe("ModalToolbar (iOS)", () => {
    it("closes with an X and saves with a done button", async () => {
        const close = jest.fn();
        const save = jest.fn();
        await render(<ModalToolbar dismiss={{ kind: "close", onPress: close }} confirm={{ label: "Save", onPress: save }} />);

        await fireEvent.press(screen.getByRole("button", { name: "Close" }));
        expect(close).toHaveBeenCalledTimes(1);

        const confirm = screen.getByRole("button", { name: "Save" });
        expect(confirm.props.accessibilityHint).toBe("checkmark");
        await fireEvent.press(confirm);
        expect(save).toHaveBeenCalledTimes(1);
    });

    it("shows Cancel as a label and passes the confirm's disabled state through", async () => {
        const save = jest.fn();
        await render(
            <ModalToolbar
                dismiss={{ kind: "cancel", onPress: jest.fn() }}
                confirm={{ label: "Create", accessibilityLabel: "Create album", disabled: true, onPress: save }}
            />,
        );

        expect(screen.getByText("Cancel")).toBeTruthy();
        const confirm = screen.getByRole("button", { name: "Create album" });
        expect(confirm.props.accessibilityState).toMatchObject({ disabled: true });
        await fireEvent.press(confirm);
        expect(save).not.toHaveBeenCalled();
    });

    it("has no trailing toolbar without a confirm action", async () => {
        await render(<ModalToolbar dismiss={{ kind: "close", onPress: jest.fn() }} />);
        expect(screen.queryByTestId("toolbar-right")).toBeNull();
    });
});
