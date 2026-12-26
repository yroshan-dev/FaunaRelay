CREATE TABLE `request_limits` (
	`bucket` text PRIMARY KEY NOT NULL,
	`expires` integer NOT NULL,
	`hits` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `window_end` ON `request_limits` (`expires`);--> statement-breakpoint
CREATE TABLE `undo_history` (
	`workspace` text NOT NULL,
	`revision` integer NOT NULL,
	`label` text NOT NULL,
	`body` text NOT NULL,
	PRIMARY KEY(`workspace`, `revision`),
	FOREIGN KEY (`workspace`) REFERENCES `workspaces`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `visitors` (
	`id` text PRIMARY KEY NOT NULL,
	`expires` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `expiry` ON `visitors` (`expires`);--> statement-breakpoint
CREATE TABLE `workspaces` (
	`id` text PRIMARY KEY NOT NULL,
	`visitor` text NOT NULL,
	`slot` text NOT NULL,
	`access` text NOT NULL,
	`zone` text NOT NULL,
	`created` text NOT NULL,
	`revision` integer NOT NULL,
	`body` text NOT NULL,
	FOREIGN KEY (`visitor`) REFERENCES `visitors`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `private_slot` ON `workspaces` (`visitor`,`slot`);