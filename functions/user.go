package forum

import (
	"database/sql"
	"errors"
	"fmt"
	"log"
)

// InsertUser inserts a new user into the database
func InsertUser(db *sql.DB, user *User) error {
	// Log input for debugging
	log.Printf("Attempting to insert user: %+v", user)

	// Check if email or username already exists
	existingUser, err := ValByEmailOrUsername(db, user.Email)
	if err != nil {
		log.Printf("Error checking existing user by email: %v", err)
		return err
	}
	if existingUser != nil {
		log.Printf("User with email %s already exists", user.Email)
		return errors.New("user with this email already exists")
	}

	existingUser, err = ValByEmailOrUsername(db, user.NickName)
	if err != nil {
		log.Printf("Error checking existing user by nickname: %v", err)
		return err
	}
	if existingUser != nil {
		log.Printf("User with nickname %s already exists", user.NickName)
		return errors.New("user with this username already exists")
	}

	// Prepare SQL statement for user insertion
	insertUserSQL := `INSERT INTO users (nickname, age, gender, firstname, lastname, email, password, avatar, about_me) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
	statement, err := db.Prepare(insertUserSQL)
	if err != nil {
		log.Printf("Error preparing SQL statement: %v", err)
		return fmt.Errorf("error preparing SQL statement: %w", err)
	}
	defer statement.Close()

	// Execute SQL statement and log potential errors
	result, err := statement.Exec(user.NickName, user.Age, user.Gender, user.FirstName, user.LastName, user.Email, user.Password, user.Avatar, user.AboutMe)
	if err != nil {
		log.Printf("Error executing SQL statement: %v", err)
		return fmt.Errorf("error executing SQL statement: %w", err)
	}

	// Log the result of the insert operation
	userID, err := result.LastInsertId()
	if err != nil {
		log.Printf("Error getting last insert ID: %v", err)
		return fmt.Errorf("error getting last insert ID: %w", err)
	}

	user.UserID = int(userID)
	log.Printf("New user registered with ID: %d", user.UserID)

	return nil
}

func ValByEmailOrUsername(db *sql.DB, input string) (*User, error) {
	user := &User{}
	query := `SELECT user_id, nickname, email, password FROM users WHERE email = ? OR nickname = ?`

	log.Printf("Attempting to find user by email or username: %s", input) // Log input for debugging

	err := db.QueryRow(query, input, input).Scan(
		&user.UserID,
		&user.NickName,
		&user.Email,
		&user.Password,
	)
	if err != nil {
		if err == sql.ErrNoRows {
			log.Printf("No user found with email or username: %s", input)
			return nil, nil // Return nil if no user was found
		}
		log.Printf("Error querying user by email or username: %v", err)
		return nil, err
	}

	log.Printf("User found: %+v", user) // Log retrieved user data
	return user, nil
}

func GetUserProfile(db *sql.DB, userID int) (map[string]interface{}, error) {
	user := &User{}
	query := `SELECT user_id, nickname, age, gender, firstname, lastname, email, avatar, about_me FROM users WHERE user_id = ?`
	err := db.QueryRow(query, userID).Scan(
		&user.UserID,
		&user.NickName,
		&user.Age,
		&user.Gender,
		&user.FirstName,
		&user.LastName,
		&user.Email,
		&user.Avatar,
		&user.AboutMe,
	)
	if err != nil {
		return nil, err
	}

	return map[string]interface{}{
		"id":        user.UserID,
		"username":  user.NickName,
		"age":       user.Age,
		"gender":    user.Gender,
		"firstName": user.FirstName,
		"lastName":  user.LastName,
		"email":     user.Email,
		"avatar":    user.Avatar,
		"aboutMe":   user.AboutMe,
	}, nil
}