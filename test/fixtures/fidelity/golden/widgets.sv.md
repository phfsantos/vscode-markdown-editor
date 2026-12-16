# Widget blocks

```kanban-board
<!-- board: fidelity-board -->
<!-- file: assets/fidelity-board.json -->
```

```table
<!-- table: fidelity-table -->
<!-- file: assets/fidelity-table.json -->
```

```dashboard
title: Fidelity Dashboard
columns: 3
widgets:
  - type: clock
    title: Current Time
    row: 1
    column: 1
```

```widget
type: timer
title: Focus Timer
initialMinutes: 25
---
data: {"timeLeft": 1500, "isRunning": false}
```

After the widgets.

