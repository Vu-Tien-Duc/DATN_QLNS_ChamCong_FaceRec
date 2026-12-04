import unittest

from services.liveness import LivenessChecker


class LivenessMetadataTest(unittest.TestCase):
    def test_requires_an_explicit_boolean_live_result(self) -> None:
        self.assertTrue(LivenessChecker.is_live_metadata({"liveness": {"is_live": True}}))
        self.assertFalse(LivenessChecker.is_live_metadata({}))
        self.assertFalse(LivenessChecker.is_live_metadata({"liveness": {}}))
        self.assertFalse(LivenessChecker.is_live_metadata({"liveness": {"is_live": "true"}}))
        self.assertFalse(LivenessChecker.is_live_metadata(None))


if __name__ == "__main__":
    unittest.main()
