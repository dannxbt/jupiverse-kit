# Changelog

## [1.3.2] - 2026-12-20

### Release Notes

- fix: validate Jupiter quotes and swap transactions before signing
- fix: persist swap mint addresses instead of full token objects
- fix: encode swap amounts with integer base units
- fix: include Token-2022 balances in the swap UI
- fix: send the optional Jupiter API key on quote requests
- fix: reject signed swaps that differ from the validated transaction
- chore: bump package version for the security hardening release

## [1.2.2] - 2025-01-10

### Release Notes

- release: initial release of Jupiverse Kit
- feat: added provider and swap components
- fix: removed console logs from hooks

## [1.2.3] - 2025-01-26

### Release Notes

- feat: added api key to swap component
- feat: updated components to use new jupiter apis
- fix: removed unused dependencies

## [1.2.4] - 2025-01-26

### Release Notes

- fix: updated swap component to use updated interface

## [1.2.5] - 2025-02-23

### Release Notes

- feat: added Jupiter Terminal components
    - `<ModalTerminal />`
    - `<IntegratedTerminal />`
    - `<WidgetTerminal />`
- refactor: removed hooks exports and utils exports
- refactor: removed uneccessary interfaces from

## [1.2.6 | 1.2.7 | 1.2.8] - 2025-02-24

### Release Notes

- fix: bug fixes and ui improvements in the terminal components

## [1.2.9] - 2025-03-01

### Release Notes

- fix: updated terminal components to v4
- chore: added @jup-ag/api package to dependencies

## [1.3.0] - 2025-04-01

### Release Notes

- feat: added reown and jupiter adapters to the provider