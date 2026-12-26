CREATE TABLE `presence` (
	`workspace` text NOT NULL,
	`caregiver` text NOT NULL,
	`seen` integer NOT NULL,
	PRIMARY KEY(`workspace`, `caregiver`),
	FOREIGN KEY (`workspace`) REFERENCES `workspaces`(`id`) ON UPDATE no action ON DELETE cascade
);
