import json
import random
from itertools import product
from pathlib import Path
import unittest

from foundry.core import Action, Predicate, SpecError, compile_protocol, manifest, rholang
from foundry.symbolic import _obligation, compile_symbolic


ROOT = Path(__file__).resolve().parents[1]


def example(name):
    return json.loads((ROOT / "examples" / f"{name}.json").read_text())


class SymbolicCompilation(unittest.TestCase):
    def test_large_guarded_workflow_and_authorized_macro(self):
        spec = example("hold-quota")
        output, source = compile_symbolic(spec)
        self.assertEqual(compile_symbolic(spec), (output, source))
        self.assertEqual(output["initial"], [1_000_000, 0, 0])
        self.assertEqual(output["preservation"]["reserve"], ["inductive", "interval_bound"])
        self.assertEqual(output["macros"]["fill_quota"]["primitive"], "reserve")
        self.assertLess(len(source), 20_000)
        with self.assertRaisesRegex(SpecError, "state budget exceeded"):
            compile_protocol(spec)

    def test_unproved_invariant_is_rejected(self):
        spec = example("hold-quota")
        spec["actions"][0]["guards"] = []
        with self.assertRaisesRegex(SpecError, "reserve, invariant 2"):
            compile_symbolic(spec)

    def test_preserves_goal_authority_and_checks_supported_goal_shape(self):
        spec = example("hold-quota")
        spec["goals"][0]["actions"].append("issue")
        with self.assertRaisesRegex(SpecError, "escalate authority"):
            compile_symbolic(spec)
        spec["goals"][0]["actions"][1] = "release"
        with self.assertRaisesRegex(SpecError, "requires one primitive"):
            compile_symbolic(spec)
        spec["goals"][0]["actions"].pop()
        spec["goals"][0]["predicates"][0]["weights"]["held"] = 2
        with self.assertRaisesRegex(SpecError, "unit-rate equality"):
            compile_symbolic(spec)

    def test_proof_obligations_are_sound_on_bounded_boxes(self):
        # Independent exhaustive evaluation of every enabled source in each
        # small box. Accepted proofs must preserve the invariant; rejected
        # (inconclusive) proofs are deliberately not assumed incorrect.
        rng = random.Random(8721)
        checked = accepted = 0
        labels = set()
        for _ in range(3000):
            caps = tuple(rng.randrange(5) for _ in range(2))
            d = tuple(rng.randrange(-3, 4) for _ in caps)
            w = tuple(rng.randrange(-3, 4) for _ in caps)
            inv = Predicate(w, rng.choice(("eq", "le", "ge")), rng.randrange(-8, 9))
            guards = tuple(Predicate(w if rng.random() < .6 else tuple(rng.randrange(-3, 4) for _ in caps),
                                     rng.choice(("eq", "le", "ge")), rng.randrange(-8, 9))
                           for _ in range(rng.randrange(3)))
            a = Action("step", ("manager",), guards, d)
            result = _obligation(inv, a, caps)
            if result is None:
                continue
            accepted += 1
            labels.add(result)
            for state in product(*(range(c + 1) for c in caps)):
                target = tuple(x + shift for x, shift in zip(state, d))
                if not inv.holds(state) or not all(g.holds(state) for g in guards):
                    continue
                if not all(0 <= x <= c for x, c in zip(target, caps)):
                    continue
                checked += 1
                self.assertTrue(inv.holds(target), (caps, state, target, inv, a, result))
        self.assertGreater(accepted, 100)
        self.assertGreater(checked, 100)
        self.assertTrue({"inductive", "interval_bound", "disabled_by_capacity", "disabled_by_constraints"} <= labels)

    def test_single_pass_preserves_both_enumerated_artifacts(self):
        for name in ("escrow", "reservation"):
            spec = example(name)
            self.assertEqual(compile_protocol(spec), (manifest(spec), rholang(spec)))
