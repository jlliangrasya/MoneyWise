@AGENTS.md

# Peso Wise — React Native (Expo) App

## Project
React Native migration of the Peso Wise web app (at `C:\Users\User\Documents\FinancialTracker\peso-wise`).
Filipino personal finance tracker targeting Google Play Store.

## Stack
- Expo 54 + Expo Router (file-based routing in `app/`)
- Firebase 12 (Firestore + Auth) — same project as web app
- React Native StyleSheet (no NativeWind)
- react-native-gifted-charts for charts
- expo-secure-store for PIN hash storage
- expo-crypto for SHA-256 hashing

## Key rules
- Currency: always ₱ (PHP), use `formatCurrency()` from `src/utils/formatCurrency.js`
- Date formatting: `en-PH` locale
- Firestore offline: enabled via `persistentLocalCache()` in `src/firebase/config.js`
- PIN: SHA-256 hash of `uid + pin`, stored in SecureStore via `src/utils/hashPin.js`
- localStorage → AsyncStorage (theme, hide-balance flags)
- localStorage → SecureStore (PIN hash)
- 5-6 loan type: flat 20% interest, NOT standard PMT

## Navigation (Expo Router)
- `app/_layout.js` — root with all providers
- `app/(auth)/login.js` — Login screen
- `app/(tabs)/` — bottom tab navigator (Home, Budget, Banks, More)
- `app/pin.js`, `app/pin-setup.js` — PIN screens
- `app/[screen].js` — secondary screens (transactions, bills, etc.)

## Source layout
- `src/screens/` — all screen components
- `src/components/` — shared UI components
- `src/contexts/` — AuthContext, ThemeContext, PinContext, ToastContext
- `src/firebase/` — Firebase service layer (UNCHANGED from web)
- `src/engine/` — business logic (UNCHANGED from web)
- `src/utils/` — utilities (mostly unchanged; hashPin.js adapted for SecureStore)
- `src/theme.js` — design tokens (replaces CSS variables)

## Firebase config
Firebase keys are in `app.json` under `extra.*`. Loaded via `expo-constants` in `src/firebase/config.js`.

## Migration status (as of May 2026)
Fully implemented:
- Login, PinSetup, PinEntry
- Dashboard (with QuickAdd FAB)
- Transactions (with search, filter, long-press delete)
- BudgetTracker (add/edit/delete budgets)
- Banks (add/remove accounts with live balances)
- More screen (full navigation drawer)
- All contexts migrated (Auth, Theme, Pin, Toast)

Placeholder screens (UI shell only — needs full implementation):
- Bills, SavingsGoals, Investments, DebtPlanner, LoanTracker
- HealthScore, SmartInsights, Reports, Challenges
- BurnRate, PaycheckAllocator, Business, Settings
- Onboarding, PendingApproval, RejectedAccount, AdminDashboard

## To run
```
cd C:\Users\User\Documents\MoneyWise\PesoWise
npx expo start --android
```
