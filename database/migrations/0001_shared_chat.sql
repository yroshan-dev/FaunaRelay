CREATE TABLE `invites` (
	`token` text PRIMARY KEY NOT NULL,
	`workspace` text NOT NULL,
	`nonce` text NOT NULL,
	`created` integer NOT NULL,
	FOREIGN KEY (`workspace`) REFERENCES `workspaces`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `one_invite` ON `invites` (`workspace`);--> statement-breakpoint
CREATE TABLE `members` (
	`workspace` text NOT NULL,
	`visitor` text NOT NULL,
	`caregiver` text NOT NULL,
	`joined` integer NOT NULL,
	PRIMARY KEY(`workspace`, `visitor`),
	FOREIGN KEY (`workspace`) REFERENCES `workspaces`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`visitor`) REFERENCES `visitors`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `one_seat` ON `members` (`workspace`,`caregiver`);--> statement-breakpoint
CREATE INDEX `member_visitor` ON `members` (`visitor`);