package db

// import (
//     "database/sql"
//     "log"

//     "github.com/golang-migrate/migrate/v4"
//     "github.com/golang-migrate/migrate/v4/database/sqlite3"
//     _ "github.com/golang-migrate/migrate/v4/source/file"
// )

// // RunMigrations applies all migrations located in the specified directory.
// func RunMigrations(db *sql.DB, migrationsDir string) error {
//     driver, err := sqlite3.WithInstance(db, &sqlite3.Config{})
//     if err != nil {
//         return err
//     }

//     m, err := migrate.NewWithDatabaseInstance(
//         "file://"+migrationsDir,
//         "sqlite3", driver)
//     if err != nil {
//         return err
//     }

//     if err := m.Up(); err != nil && err != migrate.ErrNoChange {
//         return err
//     }

//     log.Println("Migrations applied successfully!")
//     return nil
// }