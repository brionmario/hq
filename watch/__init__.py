"""The weekly watch over the personal project repositories.

Separate from `parity` because it needs nothing on disk: it reads GitHub and writes feed
files. The analyser cannot run without the SDK checkouts, and the watch should not be held
up by them.
"""

__all__ = ["collect", "config", "entry"]

from .run import collect, config, entry
