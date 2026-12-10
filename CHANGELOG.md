# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Fixed

- The client now calls the supplied or global `fetch` as a plain function. Calling it as a method of the config object throws "Illegal invocation" in browsers and Cloudflare Workers.
- Expired cache entries are refetched. Before, an entry was served for up to twice its TTL, and the expired value is now used only when the refetch fails.
- `getFearGreedIndex` returns `value` as a number, as its type says (alternative.me sends a string).
- `getTopProtocols` leaves out centralized exchange reserves (DeFiLlama category `CEX`).
- The build banner and the source header pointed at the wrong repository and license.

### Added

- Test suite for the client, cache, rate limiting, parsing and formatters (`npm test`).

## [1.0.0] - 2026-02-11

### Added

- Initial release
