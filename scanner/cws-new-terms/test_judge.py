"""Checks judge.py against the cases its rules were drawn from. Run: python3 -m unittest test_judge"""
import unittest
from judge import judge


def term(q, entrants, big=0):
    rows = [dict(name=n, users=u, age=a, rel=True) for n, u, a in entrants]
    return dict(q=q, rows=rows, big_rel=big, max_rel=max([u for _, u, _ in entrants] or [0]))


class Cases(unittest.TestCase):
    def test_whatsapp_day_two_is_go(self):
        # two days after the feature: the leader already grows fast
        r = judge(term("whatsapp audio sticker", [("A", 800, 2), ("B", 150, 2), ("C", 20, 1)]))
        self.assertEqual(r["verdict"], "GO", r["reasons"])

    def test_whatsapp_day_eighteen_is_late(self):
        r = judge(term("whatsapp audio sticker", [("A", 6000, 17), ("B", 610, 18), ("C", 112, 13)]))
        self.assertEqual(r["verdict"], "SKIP")
        self.assertIn("late", r["reasons"])

    def test_makerworld_followers_stuck(self):
        r = judge(term("makerworld to kobra", [("Leader", 600, 9), ("F1", 61, 11), ("F2", 39, 11), ("F3", 2, 3)]))
        self.assertEqual(r["verdict"], "SKIP")

    def test_needs_device_never_go(self):
        r = judge(term("makerworld to qidi", [("A", 500, 1)]))
        self.assertNotEqual(r["verdict"], "GO")

    def test_spam(self):
        r = judge(term("bank statement converter", [(f"S{i}", i % 5, 10) for i in range(12)]))
        self.assertEqual(r["verdict"], "SKIP")
        self.assertIn("spam", r["reasons"])

    def test_taken(self):
        r = judge(term("hide ai overviews", [("A", 300, 3)], big=2))
        self.assertEqual(r["verdict"], "SKIP")

    def test_off_limits(self):
        r = judge(term("youtube downloader", [("A", 900, 1)]))
        self.assertEqual(r["verdict"], "SKIP")

    def test_fresh_but_tiny_is_watch(self):
        r = judge(term("chatgpt dots", [("A", 14, 5)]))
        self.assertEqual(r["verdict"], "WATCH")


if __name__ == "__main__":
    unittest.main()
