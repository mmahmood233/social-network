package main

import (
	"database/sql"
	"fmt"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"time"

	"social-network/backend/pkg/db/sqlite"
	"social-network/backend/pkg/follow"
	"social-network/backend/pkg/session"
	"social-network/backend/pkg/user"
	"social-network/backend/routes"

	_ "github.com/mattn/go-sqlite3"
)

var database *sql.DB

func main() {
	var err error
	database, err = sql.Open("sqlite3", "/app/forum.db")
	if err != nil {
		log.Fatal(err)
	}
	defer database.Close()

	// Run database migrations
	migrationsDir := filepath.Join("backend", "pkg", "db", "migrations", "sqlite")
	err = sqlite.RunMigrations(database, migrationsDir)
	if err != nil {
		log.Fatalf("Error running migrations: %v", err)
	}

	// Check if status column exists in users table, add it if not
	// This is done separately because SQLite doesn't support IF NOT EXISTS in ALTER TABLE
	err = addStatusColumnIfNotExists(database)
	if err != nil {
		log.Printf("Error adding status column: %v", err)
	}

	// Initialize scheduled syncing of follow requests to notifications
	go follow.ScheduleFollowRequestsSync(database)

	// Initialize session cleaner
	go session.StartSessionCleaner(database)

	// Initialize user status updater
	go user.StartStatusUpdater(database)

	// Initialize routes
	router := routes.InitRoutes(database)

	// Create uploads directory if it doesn't exist
	uploadsDir := filepath.Join("uploads")
	if _, err := os.Stat(uploadsDir); os.IsNotExist(err) {
		err = os.MkdirAll(uploadsDir, 0755)
		if err != nil {
			log.Fatalf("Error creating uploads directory: %v", err)
		}
	}

	// Create avatars directory if it doesn't exist
	avatarsDir := filepath.Join("uploads", "avatars")
	if _, err := os.Stat(avatarsDir); os.IsNotExist(err) {
		err = os.MkdirAll(avatarsDir, 0755)
		if err != nil {
			log.Fatalf("Error creating avatars directory: %v", err)
		}
	}

	// Start server
	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}
	
	fmt.Printf("Server started on port %s\n", port)
	log.Fatal(http.ListenAndServe(":"+port, router))
}

// addStatusColumnIfNotExists checks if the status column exists in the users table
// and adds it if it doesn't exist
func addStatusColumnIfNotExists(db *sql.DB) error {
	// Check if the status column exists
	var columnExists bool
	err := db.QueryRow(`
		SELECT COUNT(*) > 0
		FROM pragma_table_info('users')
		WHERE name = 'status'
	`).Scan(&columnExists)
	if err != nil {
		return err
	}

	// If the column doesn't exist, add it
	if !columnExists {
		_, err = db.Exec(`ALTER TABLE users ADD COLUMN status TEXT DEFAULT 'offline'`)
		if err != nil {
			return err
		}
		log.Println("Added status column to users table")
	}

	return nil
}
