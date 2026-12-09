import { render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";

import { GuideVideo } from "@/widgets/guide-video";
import { WidgetDoneBox } from "@/widgets/widget-done-box";
import { colors, green, radius, sheetShadow, type } from "@/theme/theme";

// Figma V3 W2a to W2d, found by the Figma vs app audit (2026-12-09): the video card has 16 pt corners and the soft
// sheet shadow; the line under the button is quiet (tertiary ink); a set-up part is a forest-green wash box (20 pt
// corners, 20 pt padding) with a forest tick and its words in Paper/Heading, forest.
jest.mock("expo-video", () => ({
  useVideoPlayer: () => ({
    play: jest.fn(),
    pause: jest.fn(),
    addListener: () => ({ remove: jest.fn() }),
  }),
  VideoView: () => null,
  isPictureInPictureSupported: () => false,
}));

const flat = (style: unknown) =>
  StyleSheet.flatten(style as never) as Record<string, unknown>;

test("the video card: 16 pt corners and the sheet shadow", async () => {
  await render(<GuideVideo kind="lock" />);
  const card = flat(screen.getByTestId("guide-card-lock").props.style);
  expect(card.borderRadius).toBe(radius.control);
  const shadowed = flat(
    screen.getByTestId("guide-card-shadow-lock").props.style,
  );
  expect(shadowed.shadowOpacity).toBe(sheetShadow.shadowOpacity);
});

test("the line under the button is quiet", async () => {
  const { fireEvent } = jest.requireActual<
    typeof import("@testing-library/react-native")
  >("@testing-library/react-native");
  await render(<GuideVideo kind="lock" />);
  await fireEvent.press(
    screen.getByRole("button", { name: "Set up lock screen widget" }),
  );
  const line = screen.getByText("Watch the video, then press the side button.");
  expect(flat(line.props.style).color).toBe(colors.muted);
});

test("the set-up box: forest wash, 20 pt corners and padding, forest tick and heading text", async () => {
  await render(
    <WidgetDoneBox testID="done" label="Lock screen widget is set up" />,
  );
  const box = flat(screen.getByTestId("done").props.style);
  expect(box).toMatchObject({
    borderRadius: radius.sheet,
    padding: 20,
    overflow: "hidden",
  });
  const wash = flat(screen.getByTestId("done-wash").props.style);
  expect(wash).toMatchObject({ backgroundColor: green.forest, opacity: 0.14 });
  const tick = flat(screen.getByTestId("done-tick").props.style);
  expect(tick.backgroundColor).toBe(green.forest);
  const text = flat(
    screen.getByText("Lock screen widget is set up").props.style,
  );
  expect(text).toMatchObject({
    fontSize: type.heading.fontSize,
    color: green.forest,
  });
});
