package forum

import (
	"database/sql"
	"errors"
	"fmt"
	"log"
	"net/http"
	"encoding/json"
	"strconv"
	"strings"
)

// InsertUser inserts a new user into the database
func InsertUser(db *sql.DB, user *User) error {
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

	// Clean avatar path - remove 'uploads/' prefix if it exists
	if user.Avatar != "" {
		user.Avatar = strings.TrimPrefix(user.Avatar, "uploads/")
	}

	// Prepare SQL statement for user insertion
	insertUserSQL := `INSERT INTO users (nickname, date_of_birth, gender, firstname, lastname, email, password, avatar, about_me) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
	statement, err := db.Prepare(insertUserSQL)
	if err != nil {
		log.Printf("Error preparing SQL statement: %v", err)
		return fmt.Errorf("error preparing SQL statement: %w", err)
	}
	defer statement.Close()

	// Execute SQL statement
	result, err := statement.Exec(user.NickName, user.DateOfBirth, user.Gender, user.FirstName, user.LastName, user.Email, user.Password, user.Avatar, user.AboutMe)
	if err != nil {
		log.Printf("Error executing SQL statement: %v", err)
		return fmt.Errorf("error executing SQL statement: %w", err)
	}

	// Get the inserted user ID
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

// GetUserProfile handles requests to retrieve user profile information
func GetUserProfile(w http.ResponseWriter, r *http.Request, db *sql.DB) {
    w.Header().Set("Content-Type", "application/json")

    // Get the user ID from the query parameters
    userIDStr := r.URL.Query().Get("userId")
    requesterIDStr := r.URL.Query().Get("requesterId")

    userID, err := strconv.Atoi(userIDStr)
    if err != nil {
        http.Error(w, "Invalid user ID", http.StatusBadRequest)
        return
    }

    requesterID, err := strconv.Atoi(requesterIDStr)
    if err != nil {
        http.Error(w, "Invalid requester ID", http.StatusBadRequest)
        return
    }

    // Fetch user information from the database
    var profile User
    var profileVisibility string

    err = db.QueryRow("SELECT user_id, nickname, age, gender, firstname, lastname, email, avatar, about_me, profile_visibility FROM users WHERE user_id = ?", userID).Scan(
        &profile.UserID,
        &profile.NickName,
        &profile.DateOfBirth,
        &profile.Gender,
        &profile.FirstName,
        &profile.LastName,
        &profile.Email,
        &profile.Avatar,
        &profile.AboutMe,
        &profileVisibility,
    )
    if err != nil {
        if err == sql.ErrNoRows {
            http.Error(w, "User not found", http.StatusNotFound)
            return
        }
        log.Printf("Error retrieving user profile: %v", err)
        http.Error(w, "Error retrieving user profile", http.StatusInternalServerError)
        return
    }

    // Check profile visibility
    if profileVisibility == "private" && requesterID != userID {
        var isAcceptedFollower bool
        err = db.QueryRow("SELECT EXISTS(SELECT 1 FROM followers WHERE follower_id = ? AND followed_id = ? AND status = 'accepted')", requesterID, userID).Scan(&isAcceptedFollower)
        if err != nil {
            log.Printf("Error checking follower status: %v", err)
            http.Error(w, "Error checking permissions", http.StatusInternalServerError)
            return
        }
        if !isAcceptedFollower {
            http.Error(w, "Profile is private", http.StatusForbidden)
            return
        }
    }

    // Prepare and send the JSON response
    response := map[string]interface{}{
        "userID":      profile.UserID,
        "nickname":    profile.NickName,
        "age":         profile.DateOfBirth,
        "gender":      profile.Gender,
        "firstName":   profile.FirstName,
        "lastName":    profile.LastName,
        "email":       profile.Email,
        "avatar":      profile.Avatar,
        "aboutMe":     profile.AboutMe,
    }
    json.NewEncoder(w).Encode(map[string]interface{}{
        "success": true,
        "profile": response,
    })
}