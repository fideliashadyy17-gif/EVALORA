"""Family registry: `family(name)` decorator collects functions into FAMILIES."""

from __future__ import annotations

from typing import Callable

FAMILIES: dict[str, Callable] = {}


def family(name: str):
    def deco(fn: Callable) -> Callable:
        if name in FAMILIES:
            raise KeyError(f"duplicate family {name!r}")
        FAMILIES[name] = fn
        return fn
    return deco


# Import all family modules so they register themselves.
from . import early  # noqa: E402,F401
from . import middle  # noqa: E402,F401
from . import upper  # noqa: E402,F401


def get(name: str) -> Callable:
    try:
        return FAMILIES[name]
    except KeyError:
        raise KeyError(f"unknown family {name!r}; known: {sorted(FAMILIES)}") from None
