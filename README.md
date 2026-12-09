# bills-tv
A simple Buffalo game-day home screen.

Both team views update automatically from ESPN's public NFL schedule and scoreboard.
The page checks every 30 seconds while visible and as soon as it returns to the foreground.
An official final switches the headline and countdown to the team's next game; a flex-scheduled
game shows its opponent but does not count down until kickoff is confirmed. Saved schedule data
is used offline, and an overdue unresolved game is shown as unconfirmed rather than live.

Playback records are matched to the current matchup and exact kickoff and must use an authorized
provider domain. Expired or previous-game links never move forward to the next matchup.
