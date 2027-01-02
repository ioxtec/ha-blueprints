# Household card

Copy `iox-household.js` to the Home Assistant www directory and register `/local/iox-household.js?v=1` as a JavaScript module in Dashboard resources. Reload and add a manual card.

```yaml
type: custom:iox-household
entities:
  - person.example
  - person.guest
```

The card shows up to three people per row. It uses Home Assistant profile images with an initial fallback. Time is based on the last person state change, not GPS coordinate updates. Tapping a person opens their details. Only place the card on dashboards where viewers should see those zones.

Run `node --test tests/household.test.mjs` from the repository root.
