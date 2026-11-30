"""With Playwright Chromium installed and Vite running, run python tests/mobile_smoke.py."""

import os
import re
import unittest

from playwright.sync_api import expect, sync_playwright


class MobileSmoke(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.playwright = sync_playwright().start()
        cls.addClassCleanup(cls.playwright.stop)
        cls.browser = cls.playwright.chromium.launch(headless=True)
        cls.addClassCleanup(cls.browser.close)

    def setUp(self):
        self.context = self.browser.new_context(
            viewport={"width": 320, "height": 640}, is_mobile=True, has_touch=True,
        )
        self.addCleanup(self.context.close)
        self.page = self.context.new_page()
        self.page.set_default_timeout(10000)
        self.errors = []
        self.page.on("pageerror", lambda error: self.errors.append(str(error)))
        self.page.goto(os.environ.get("TOWER_TEST_URL", "http://127.0.0.1:5173/"))
        self.page.wait_for_load_state("networkidle")

    def tearDown(self):
        self.assertEqual(self.errors, [])

    def button(self, name):
        return self.page.get_by_role("button", name=name, exact=isinstance(name, str))

    def practice_screen(self):
        for label in ("Let's go", "2 a week", "Skip"):
            self.button(label).tap()
        expect(self.page.get_by_role("heading", name="Log with one thumb")).to_be_visible()

    def create_workout(self, picker):
        self.button("Continue").tap()
        self.button(re.compile(rf"^{picker} Exercises")).tap()
        self.button(f"{picker} it is").tap()
        self.button("Pick exercises").tap()
        self.add_bench_press()

    def add_bench_press(self):
        self.page.get_by_placeholder("Search exercises or muscle").fill("DB bench press")
        self.button(re.compile(r"^DB bench press Chest")).tap()
        self.button("Add 1 exercise").tap()
        expect(self.button("Start workout")).to_be_visible()

    def test_number_controls_work_with_tap_keyboard_and_drag(self):
        self.practice_screen()
        practice = self.page.get_by_role("spinbutton", name="Practice: kg each")
        self.button("Increase Practice: kg each").tap()
        expect(practice).to_have_attribute("aria-valuenow", "12.5")

        self.create_workout("Side")
        self.button(re.compile(r"^DB bench press 12\.5 kg")).tap()
        default_reps = self.page.get_by_role("spinbutton", name=re.compile(r"starting reps: reps"))
        self.button(re.compile(r"^Increase .*starting reps: reps")).tap()
        expect(default_reps).to_have_attribute("aria-valuenow", "11")
        self.button("Start workout").tap()
        self.button("DB bench press").tap()

        weight = self.page.get_by_role("spinbutton", name=re.compile(r"set 1: kg each"))
        reps = self.page.get_by_role("spinbutton", name=re.compile(r"set 1: reps"))
        expect(reps).to_have_attribute("aria-valuenow", "11")
        decrease_weight = self.button(re.compile(r"^Decrease .*set 1: kg each$"))
        increase_reps = self.button(re.compile(r"^Increase .*set 1: reps$"))
        for control in (decrease_weight, increase_reps):
            box = control.bounding_box()
            self.assertGreaterEqual(box["width"], 44)
            self.assertGreaterEqual(box["height"], 44)
        decrease_weight.tap()
        expect(weight).to_have_attribute("aria-valuenow", "10")

        reps.press("ArrowUp")
        expect(reps).to_be_focused()
        expect(reps).to_have_attribute("aria-valuenow", "12")
        self.assertEqual(reps.evaluate("el => getComputedStyle(el).outlineWidth"), "2px")
        reps.press("End")
        expect(reps).to_have_attribute("aria-valuenow", "200")
        expect(increase_reps).to_be_disabled()
        reps.press("Home")
        expect(reps).to_have_attribute("aria-valuenow", "0")
        expect(self.button(re.compile(r"^Decrease .*set 1: reps$"))).to_be_disabled()
        increase_reps.tap()
        expect(reps).to_have_attribute("aria-valuenow", "1")

        box = reps.bounding_box()
        x, y = box["x"] + box["width"] / 2, box["y"] + box["height"] / 2
        self.page.mouse.move(x, y)
        self.page.mouse.down()
        self.page.mouse.move(x, y - 44)
        expect(reps).to_have_attribute("aria-valuenow", "2")
        self.page.wait_for_timeout(80)  # Hold the current number before releasing, with no fling.
        self.page.mouse.up()

        self.page.reload()
        self.button("DB bench press").tap()
        expect(weight).to_have_attribute("aria-valuenow", "10")
        expect(reps).to_have_attribute("aria-valuenow", "2")

    def test_home_resumes_the_saved_draft_in_one_tap(self):
        self.page.set_viewport_size({"width": 390, "height": 844})
        self.practice_screen()
        self.create_workout("Bottom")
        self.button("Back").tap()
        self.button("Start workout").tap()
        expect(self.page.get_by_role("heading", name="Start workout")).to_be_visible()
        self.button(re.compile(r"^Workout A DB bench press")).tap()
        self.button("DB bench press").tap()
        self.button(re.compile(r"^Increase .*set 1: reps$")).tap()
        draft_url = self.page.url
        self.button("Leave and keep draft").tap()
        expect(self.page.get_by_text("Draft saved. Resume from your tower.")).to_be_visible()
        self.page.reload()

        resume = self.page.get_by_role("link", name="Resume workout", exact=True)
        expect(resume).to_be_in_viewport()
        resume.tap()
        expect(self.page).to_have_url(draft_url)
        self.button("DB bench press").tap()
        reps = self.page.get_by_role("spinbutton", name=re.compile(r"set 1: reps"))
        expect(reps).to_have_attribute("aria-valuenow", "11")

        self.button("Leave and keep draft").tap()
        self.button("Workout library").tap()
        expect(self.page.get_by_role("heading", name="Workout library")).to_be_visible()
        expect(self.button("Edit Workout A")).to_be_visible()
        self.button(re.compile(r"^New workout")).tap()
        workout_name = self.page.get_by_role("textbox", name="Workout name")
        expect(workout_name).to_have_value("Workout B")
        self.add_bench_press()
        self.button("Start workout").tap()
        warning = self.page.get_by_text("Discard your unfinished workout and start this one?")
        expect(warning).to_be_visible()
        self.button("Cancel").tap()
        expect(warning).to_be_hidden()
        expect(workout_name).to_have_value("Workout B")

        self.button("Back").tap()
        self.button("Workout library").tap()
        self.button(re.compile(r"^Workout B DB bench press")).tap()
        expect(warning).to_be_visible()
        self.button("Cancel").tap()
        expect(warning).to_be_hidden()
        self.page.touchscreen.tap(195, 8)  # Dismiss the workout library backdrop.
        resume.tap()
        expect(self.page).to_have_url(draft_url)

        self.button("Leave and keep draft").tap()
        self.button("Workout library").tap()
        self.button(re.compile(r"^Workout B DB bench press")).tap()
        self.button("Discard").tap()
        expect(self.page.get_by_role("heading", name="Workout B", exact=True)).to_be_visible()
        self.assertNotEqual(self.page.url, draft_url)


if __name__ == "__main__":
    unittest.main()
