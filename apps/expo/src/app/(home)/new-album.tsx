import { toolbarIcon } from "@/src/components/PlatformIcon/toolbar-icon";
import { AlbumDetailsFields, type AlbumDetailsFormData } from "@/src/components/albums/album-details-fields";
import { useAppTheme } from "@/src/context/AppThemeContext";
import { api } from "@shutterspace/backend/convex/_generated/api";
import { useMutation } from "convex/react";
import { router, Stack } from "expo-router";
import { useNavigation, usePreventRemove } from "expo-router/react-navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Alert, Keyboard, ScrollView } from "react-native";

export default function NewAlbumScreen() {
   const { colors } = useAppTheme();
   const navigation = useNavigation();
   const createNewAlbum = useMutation(api.albums.createNewAlbum);

   const [isSubmitting, setIsSubmitting] = useState(false);

   const {
      control,
      handleSubmit,
      reset,
      formState: { errors, isValid, isDirty },
   } = useForm<AlbumDetailsFormData>({
      mode: "onChange",
      defaultValues: {
         title: "",
         description: "",
         openInvites: true,
      },
   });

   usePreventRemove(isDirty, ({ data }) => {
      Keyboard.dismiss();
      Alert.alert(
         "Unsaved Changes",
         "You have unsaved changes. Are you sure you want to leave?",
         [
            { text: "Cancel", style: "cancel" },
            {
               text: "Leave",
               style: "destructive",
               onPress: () => navigation.dispatch(data.action),
            },
         ],
      );
   });

   const onCreate = async (data: AlbumDetailsFormData) => {
      setIsSubmitting(true);
      try {
         const albumId = await createNewAlbum({
            title: data.title.trim(),
            description: data.description.trim() || undefined,
            openInvites: data.openInvites,
         });

         reset(data);
         router.dismiss();
         router.push(`/(home)/album/${albumId}`);
      } catch (error) {
         console.error("Failed to create album:", error);
         Alert.alert(
            "Couldn't Create Album",
            error instanceof Error ? error.message : "Please try again.",
         );
      } finally {
         setIsSubmitting(false);
      }
   };

   return (
      <>
         <Stack.Screen options={{ gestureEnabled: !isDirty }} />

         <Stack.Toolbar placement="left">
            <Stack.Toolbar.Button onPress={() => router.back()}>
               <Stack.Toolbar.Label>Cancel</Stack.Toolbar.Label>
            </Stack.Toolbar.Button>
         </Stack.Toolbar>

         <Stack.Toolbar placement="right">
            <Stack.Toolbar.Button
               icon={toolbarIcon("checkmark")}
               disabled={!isValid || isSubmitting}
               onPress={handleSubmit(onCreate)}
            />
         </Stack.Toolbar>

         <ScrollView
            contentInsetAdjustmentBehavior="automatic"
            keyboardShouldPersistTaps="handled"
            automaticallyAdjustContentInsets
            style={{ flex: 1, backgroundColor: colors.background }}
            contentContainerStyle={{ padding: 16 }}
         >
            <AlbumDetailsFields control={control} errors={errors} autoFocusTitle />
         </ScrollView>
      </>
   );
}
