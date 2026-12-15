CREATE TYPE "public"."hotel_tier" AS ENUM('budget', 'value', 'upgrade');--> statement-breakpoint
CREATE TYPE "public"."outbound_click_type" AS ENUM('flight', 'hotel');--> statement-breakpoint
CREATE TYPE "public"."price_alert_status" AS ENUM('pending', 'active', 'unsubscribed');--> statement-breakpoint
CREATE TYPE "public"."weekend_window" AS ENUM('fri-sun', 'sat-mon', 'fri-mon');--> statement-breakpoint
CREATE TABLE "airports" (
	"iata" char(3) PRIMARY KEY NOT NULL,
	"city" text NOT NULL,
	"country" text NOT NULL,
	"lat" double precision NOT NULL,
	"lng" double precision NOT NULL,
	"is_launch_hub" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "airports_iata_upper_chk" CHECK ("airports"."iata" ~ '^[A-Z]{3}$'),
	CONSTRAINT "airports_lat_range_chk" CHECK ("airports"."lat" >= -90 AND "airports"."lat" <= 90),
	CONSTRAINT "airports_lng_range_chk" CHECK ("airports"."lng" >= -180 AND "airports"."lng" <= 180)
);
--> statement-breakpoint
CREATE TABLE "cached_flights" (
	"id" text PRIMARY KEY NOT NULL,
	"origin_iata" char(3) NOT NULL,
	"dest_iata" char(3) NOT NULL,
	"weekend_window" "weekend_window" NOT NULL,
	"depart_date" date NOT NULL,
	"return_date" date NOT NULL,
	"depart_at" timestamp with time zone NOT NULL,
	"return_at" timestamp with time zone NOT NULL,
	"airline" text NOT NULL,
	"stops" smallint DEFAULT 0 NOT NULL,
	"duration_min" integer NOT NULL,
	"price_eur" numeric(10, 2) NOT NULL,
	"affiliate_url" text NOT NULL,
	"partner_name" text NOT NULL,
	"found_at" timestamp with time zone NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cached_flights_dest_iata_upper_chk" CHECK ("cached_flights"."dest_iata" ~ '^[A-Z]{3}$'),
	CONSTRAINT "cached_flights_distinct_airports_chk" CHECK ("cached_flights"."origin_iata" <> "cached_flights"."dest_iata"),
	CONSTRAINT "cached_flights_return_after_depart_date_chk" CHECK ("cached_flights"."return_date" > "cached_flights"."depart_date"),
	CONSTRAINT "cached_flights_return_after_depart_at_chk" CHECK ("cached_flights"."return_at" > "cached_flights"."depart_at"),
	CONSTRAINT "cached_flights_stops_nonnegative_chk" CHECK ("cached_flights"."stops" >= 0),
	CONSTRAINT "cached_flights_duration_positive_chk" CHECK ("cached_flights"."duration_min" > 0),
	CONSTRAINT "cached_flights_price_nonnegative_chk" CHECK ("cached_flights"."price_eur" >= 0)
);
--> statement-breakpoint
CREATE TABLE "cached_hotels" (
	"id" text PRIMARY KEY NOT NULL,
	"city_slug" text NOT NULL,
	"weekend_window" "weekend_window" NOT NULL,
	"check_in_date" date NOT NULL,
	"check_out_date" date NOT NULL,
	"guests" smallint DEFAULT 2 NOT NULL,
	"tier" "hotel_tier" NOT NULL,
	"name" text NOT NULL,
	"stars" smallint NOT NULL,
	"rating" numeric(3, 1) NOT NULL,
	"review_count" integer DEFAULT 0 NOT NULL,
	"distance_km" numeric(5, 2) NOT NULL,
	"perks" jsonb NOT NULL,
	"price_total_eur" numeric(10, 2) NOT NULL,
	"price_per_night_eur" numeric(10, 2) NOT NULL,
	"affiliate_url" text NOT NULL,
	"partner_name" text NOT NULL,
	"meets_quality_floor" boolean DEFAULT true NOT NULL,
	"found_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cached_hotels_guests_chk" CHECK ("cached_hotels"."guests" IN (1, 2)),
	CONSTRAINT "cached_hotels_checkout_after_checkin_chk" CHECK ("cached_hotels"."check_out_date" > "cached_hotels"."check_in_date"),
	CONSTRAINT "cached_hotels_stars_range_chk" CHECK ("cached_hotels"."stars" >= 1 AND "cached_hotels"."stars" <= 5),
	CONSTRAINT "cached_hotels_rating_range_chk" CHECK ("cached_hotels"."rating" >= 0 AND "cached_hotels"."rating" <= 10),
	CONSTRAINT "cached_hotels_review_count_nonnegative_chk" CHECK ("cached_hotels"."review_count" >= 0),
	CONSTRAINT "cached_hotels_distance_nonnegative_chk" CHECK ("cached_hotels"."distance_km" >= 0),
	CONSTRAINT "cached_hotels_perks_array_chk" CHECK (jsonb_typeof("cached_hotels"."perks") = 'array' AND jsonb_array_length("cached_hotels"."perks") BETWEEN 1 AND 2),
	CONSTRAINT "cached_hotels_price_per_night_positive_chk" CHECK ("cached_hotels"."price_per_night_eur" > 0),
	CONSTRAINT "cached_hotels_price_total_gte_night_chk" CHECK ("cached_hotels"."price_total_eur" >= "cached_hotels"."price_per_night_eur")
);
--> statement-breakpoint
CREATE TABLE "cities" (
	"slug" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"country" text NOT NULL,
	"iata" char(3) NOT NULL,
	"image_url" text NOT NULL,
	"center_lat" double precision NOT NULL,
	"center_lng" double precision NOT NULL,
	"avg_weekend_total_eur" numeric(10, 2) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cities_slug_format_chk" CHECK ("cities"."slug" ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
	CONSTRAINT "cities_iata_upper_chk" CHECK ("cities"."iata" ~ '^[A-Z]{3}$'),
	CONSTRAINT "cities_center_lat_range_chk" CHECK ("cities"."center_lat" >= -90 AND "cities"."center_lat" <= 90),
	CONSTRAINT "cities_center_lng_range_chk" CHECK ("cities"."center_lng" >= -180 AND "cities"."center_lng" <= 180),
	CONSTRAINT "cities_avg_weekend_total_positive_chk" CHECK ("cities"."avg_weekend_total_eur" > 0)
);
--> statement-breakpoint
CREATE TABLE "outbound_clicks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"click_type" "outbound_click_type" NOT NULL,
	"deal_id" text,
	"origin_iata" char(3) NOT NULL,
	"dest_city_slug" text NOT NULL,
	"partner_name" text NOT NULL,
	"offer_id" text NOT NULL,
	"quoted_price_eur" numeric(10, 2) NOT NULL,
	"guests" smallint DEFAULT 2 NOT NULL,
	"sub_id" text NOT NULL,
	"utm_source" text,
	"utm_medium" text,
	"utm_campaign" text,
	"utm_content" text,
	"clicked_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "outbound_clicks_origin_iata_upper_chk" CHECK ("outbound_clicks"."origin_iata" ~ '^[A-Z]{3}$'),
	CONSTRAINT "outbound_clicks_guests_chk" CHECK ("outbound_clicks"."guests" IN (1, 2)),
	CONSTRAINT "outbound_clicks_quoted_price_nonnegative_chk" CHECK ("outbound_clicks"."quoted_price_eur" >= 0)
);
--> statement-breakpoint
CREATE TABLE "price_alerts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"origin_iata" char(3) NOT NULL,
	"dest_city_slug" text,
	"max_total_eur" numeric(10, 2) NOT NULL,
	"guests" smallint DEFAULT 2 NOT NULL,
	"status" "price_alert_status" DEFAULT 'pending' NOT NULL,
	"confirm_token_hash" text,
	"unsubscribe_token_hash" text NOT NULL,
	"confirmed_at" timestamp with time zone,
	"last_notified_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "price_alerts_email_route_guests_uq" UNIQUE NULLS NOT DISTINCT("email","origin_iata","dest_city_slug","guests"),
	CONSTRAINT "price_alerts_guests_chk" CHECK ("price_alerts"."guests" IN (1, 2)),
	CONSTRAINT "price_alerts_max_total_positive_chk" CHECK ("price_alerts"."max_total_eur" > 0)
);
--> statement-breakpoint
CREATE TABLE "trap_alerts" (
	"id" text PRIMARY KEY NOT NULL,
	"origin_iata" char(3) NOT NULL,
	"dest_city_slug" text NOT NULL,
	"weekend_window" "weekend_window" NOT NULL,
	"depart_date" date NOT NULL,
	"return_date" date NOT NULL,
	"flight_price_eur" numeric(10, 2) NOT NULL,
	"median_hotel_night_eur" numeric(10, 2) NOT NULL,
	"total_solo_weekend_eur" numeric(10, 2) NOT NULL,
	"severity_ratio" numeric(8, 2) NOT NULL,
	"headline" text NOT NULL,
	"cached_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "trap_alerts_return_after_depart_chk" CHECK ("trap_alerts"."return_date" > "trap_alerts"."depart_date"),
	CONSTRAINT "trap_alerts_flight_price_nonnegative_chk" CHECK ("trap_alerts"."flight_price_eur" >= 0),
	CONSTRAINT "trap_alerts_median_hotel_positive_chk" CHECK ("trap_alerts"."median_hotel_night_eur" > 0),
	CONSTRAINT "trap_alerts_total_solo_positive_chk" CHECK ("trap_alerts"."total_solo_weekend_eur" > 0),
	CONSTRAINT "trap_alerts_severity_positive_chk" CHECK ("trap_alerts"."severity_ratio" > 0)
);
--> statement-breakpoint
CREATE TABLE "weekend_deals" (
	"id" text PRIMARY KEY NOT NULL,
	"origin_iata" char(3) NOT NULL,
	"dest_city_slug" text NOT NULL,
	"weekend_window" "weekend_window" NOT NULL,
	"depart_date" date NOT NULL,
	"return_date" date NOT NULL,
	"guests" smallint DEFAULT 2 NOT NULL,
	"flight_id" text NOT NULL,
	"selected_hotel_id" text NOT NULL,
	"hotel_ids" jsonb NOT NULL,
	"total_per_person_eur" numeric(10, 2) NOT NULL,
	"total_group_eur" numeric(10, 2) NOT NULL,
	"value_score" numeric(10, 2) NOT NULL,
	"is_roccos_pick" boolean DEFAULT false NOT NULL,
	"is_trap" boolean DEFAULT false NOT NULL,
	"trap_reason" text,
	"cached_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "weekend_deals_guests_chk" CHECK ("weekend_deals"."guests" IN (1, 2)),
	CONSTRAINT "weekend_deals_return_after_depart_chk" CHECK ("weekend_deals"."return_date" > "weekend_deals"."depart_date"),
	CONSTRAINT "weekend_deals_hotel_ids_array_chk" CHECK (jsonb_typeof("weekend_deals"."hotel_ids") = 'array' AND jsonb_array_length("weekend_deals"."hotel_ids") BETWEEN 1 AND 3),
	CONSTRAINT "weekend_deals_total_per_person_positive_chk" CHECK ("weekend_deals"."total_per_person_eur" > 0),
	CONSTRAINT "weekend_deals_total_group_gte_per_person_chk" CHECK ("weekend_deals"."total_group_eur" >= "weekend_deals"."total_per_person_eur"),
	CONSTRAINT "weekend_deals_trap_reason_required_chk" CHECK (NOT "weekend_deals"."is_trap" OR ("weekend_deals"."trap_reason" IS NOT NULL AND length(trim("weekend_deals"."trap_reason")) > 0)),
	CONSTRAINT "weekend_deals_trap_not_roccos_pick_chk" CHECK (NOT ("weekend_deals"."is_trap" AND "weekend_deals"."is_roccos_pick"))
);
--> statement-breakpoint
ALTER TABLE "cached_flights" ADD CONSTRAINT "cached_flights_origin_iata_airports_iata_fk" FOREIGN KEY ("origin_iata") REFERENCES "public"."airports"("iata") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cached_hotels" ADD CONSTRAINT "cached_hotels_city_slug_cities_slug_fk" FOREIGN KEY ("city_slug") REFERENCES "public"."cities"("slug") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "outbound_clicks" ADD CONSTRAINT "outbound_clicks_deal_id_weekend_deals_id_fk" FOREIGN KEY ("deal_id") REFERENCES "public"."weekend_deals"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "price_alerts" ADD CONSTRAINT "price_alerts_origin_iata_airports_iata_fk" FOREIGN KEY ("origin_iata") REFERENCES "public"."airports"("iata") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "price_alerts" ADD CONSTRAINT "price_alerts_dest_city_slug_cities_slug_fk" FOREIGN KEY ("dest_city_slug") REFERENCES "public"."cities"("slug") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trap_alerts" ADD CONSTRAINT "trap_alerts_origin_iata_airports_iata_fk" FOREIGN KEY ("origin_iata") REFERENCES "public"."airports"("iata") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trap_alerts" ADD CONSTRAINT "trap_alerts_dest_city_slug_cities_slug_fk" FOREIGN KEY ("dest_city_slug") REFERENCES "public"."cities"("slug") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "weekend_deals" ADD CONSTRAINT "weekend_deals_origin_iata_airports_iata_fk" FOREIGN KEY ("origin_iata") REFERENCES "public"."airports"("iata") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "weekend_deals" ADD CONSTRAINT "weekend_deals_dest_city_slug_cities_slug_fk" FOREIGN KEY ("dest_city_slug") REFERENCES "public"."cities"("slug") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "weekend_deals" ADD CONSTRAINT "weekend_deals_flight_id_cached_flights_id_fk" FOREIGN KEY ("flight_id") REFERENCES "public"."cached_flights"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "weekend_deals" ADD CONSTRAINT "weekend_deals_selected_hotel_id_cached_hotels_id_fk" FOREIGN KEY ("selected_hotel_id") REFERENCES "public"."cached_hotels"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "airports_launch_hub_idx" ON "airports" USING btree ("is_launch_hub");--> statement-breakpoint
CREATE UNIQUE INDEX "cached_flights_route_window_uq" ON "cached_flights" USING btree ("origin_iata","dest_iata","weekend_window","depart_date");--> statement-breakpoint
CREATE INDEX "cached_flights_origin_window_date_idx" ON "cached_flights" USING btree ("origin_iata","weekend_window","depart_date");--> statement-breakpoint
CREATE INDEX "cached_flights_expires_at_idx" ON "cached_flights" USING btree ("expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "cached_hotels_city_window_guests_tier_uq" ON "cached_hotels" USING btree ("city_slug","weekend_window","check_in_date","guests","tier");--> statement-breakpoint
CREATE INDEX "cached_hotels_city_dates_idx" ON "cached_hotels" USING btree ("city_slug","check_in_date","check_out_date");--> statement-breakpoint
CREATE INDEX "cached_hotels_expires_at_idx" ON "cached_hotels" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "cities_iata_idx" ON "cities" USING btree ("iata");--> statement-breakpoint
CREATE INDEX "cities_country_idx" ON "cities" USING btree ("country");--> statement-breakpoint
CREATE INDEX "outbound_clicks_clicked_at_idx" ON "outbound_clicks" USING btree ("clicked_at");--> statement-breakpoint
CREATE INDEX "outbound_clicks_campaign_type_idx" ON "outbound_clicks" USING btree ("utm_campaign","click_type");--> statement-breakpoint
CREATE INDEX "outbound_clicks_deal_id_idx" ON "outbound_clicks" USING btree ("deal_id");--> statement-breakpoint
CREATE INDEX "price_alerts_status_origin_idx" ON "price_alerts" USING btree ("status","origin_iata");--> statement-breakpoint
CREATE UNIQUE INDEX "trap_alerts_route_window_date_uq" ON "trap_alerts" USING btree ("origin_iata","dest_city_slug","weekend_window","depart_date");--> statement-breakpoint
CREATE INDEX "trap_alerts_origin_severity_idx" ON "trap_alerts" USING btree ("origin_iata","severity_ratio");--> statement-breakpoint
CREATE UNIQUE INDEX "weekend_deals_route_window_guests_uq" ON "weekend_deals" USING btree ("origin_iata","dest_city_slug","weekend_window","depart_date","guests");--> statement-breakpoint
CREATE INDEX "weekend_deals_origin_window_date_guests_score_idx" ON "weekend_deals" USING btree ("origin_iata","weekend_window","depart_date","guests","value_score");--> statement-breakpoint
CREATE INDEX "weekend_deals_origin_total_idx" ON "weekend_deals" USING btree ("origin_iata","guests","total_per_person_eur");--> statement-breakpoint
CREATE INDEX "weekend_deals_dest_slug_idx" ON "weekend_deals" USING btree ("dest_city_slug");