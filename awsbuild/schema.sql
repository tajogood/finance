CREATE TABLE IF NOT EXISTS `models` (
	`owner` text NOT NULL,
	`id` text NOT NULL,
	`version` integer NOT NULL,
	`updated` integer NOT NULL,
	`data` text NOT NULL,
	PRIMARY KEY(`owner`, `id`)
);
CREATE TABLE IF NOT EXISTS `members` (
	`team` text NOT NULL,
	`email` text NOT NULL,
	`role` text NOT NULL,
	PRIMARY KEY(`team`, `email`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `teams` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`admin` text NOT NULL
);
CREATE TABLE IF NOT EXISTS `following` (
	`owner` text NOT NULL,
	`code` text NOT NULL,
	`name` text NOT NULL,
	`seen` integer NOT NULL,
	PRIMARY KEY(`owner`, `code`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `market` (
	`id` text PRIMARY KEY NOT NULL,
	`updated` integer NOT NULL,
	`data` text NOT NULL
);
CREATE TABLE IF NOT EXISTS `workspace_history` (
	`owner` text NOT NULL,
	`seq` integer NOT NULL,
	`updated` integer NOT NULL,
	`payload` text NOT NULL,
	PRIMARY KEY(`owner`, `seq`)
);
